package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"time"

	scientificcompute "github.com/scienceol/liyanlabs-plugin-scientific-compute"
)

const (
	mcpVersion = "2025-06-18"
	frameLimit = 1 << 20
)

type request struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params"`
}

type sessionState uint8

const (
	awaitingInitialize sessionState = iota
	awaitingNotification
	ready
)

func serve(ctx context.Context, input io.Reader, output io.Writer, configuredOrigin string, transport http.RoundTripper) error {
	client := &http.Client{
		Transport:     transport,
		Timeout:       15 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	reader := bufio.NewReaderSize(input, frameLimit+1)
	writer := json.NewEncoder(output)
	state := awaitingInitialize
	for {
		frame, err := reader.ReadSlice('\n')
		if len(frame) == 0 && errors.Is(err, io.EOF) {
			return nil
		}
		if len(frame) > frameLimit || err != nil && !errors.Is(err, io.EOF) {
			return errUnavailable
		}
		if err := ctx.Err(); err != nil {
			return err
		}
		var req request
		if decodeClosed(frame, &req) != nil || req.JSONRPC != "2.0" {
			return errUnavailable
		}
		if len(req.ID) == 0 {
			if state != awaitingNotification || req.Method != "notifications/initialized" || decodeClosed(req.Params, new(struct{})) != nil {
				return errUnavailable
			}
			state = ready
			continue
		}
		if !validRequestID(req.ID) {
			return errUnavailable
		}
		result, err := handleRequest(ctx, client, configuredOrigin, req, &state)
		if err != nil {
			return err
		}
		response := struct {
			JSONRPC string          `json:"jsonrpc"`
			ID      json.RawMessage `json:"id"`
			Result  any             `json:"result"`
		}{"2.0", req.ID, result}
		if err := writer.Encode(response); err != nil {
			return err
		}
	}
}

func handleRequest(ctx context.Context, client *http.Client, configuredOrigin string, req request, state *sessionState) (any, error) {
	switch req.Method {
	case "initialize":
		var params struct {
			ProtocolVersion string                     `json:"protocolVersion"`
			Capabilities    map[string]json.RawMessage `json:"capabilities"`
			ClientInfo      struct {
				Name    string `json:"name"`
				Version string `json:"version"`
			} `json:"clientInfo"`
		}
		if *state != awaitingInitialize || decodeClosed(req.Params, &params) != nil || params.ProtocolVersion != mcpVersion ||
			params.Capabilities == nil || params.ClientInfo.Name != "liyanlabs-runner" || params.ClientInfo.Version == "" {
			return nil, errUnavailable
		}
		*state = awaitingNotification
		return map[string]any{
			"protocolVersion": mcpVersion,
			"capabilities":    map[string]any{"tools": map[string]bool{"listChanged": false}},
			"serverInfo":      map[string]string{"name": "liyanlabs-scientific-compute", "version": "2.0.0"},
		}, nil
	case "tools/list":
		if *state != ready || decodeClosed(req.Params, new(struct{})) != nil {
			return nil, errUnavailable
		}
		return listTools()
	case "tools/call":
		var call toolCall
		if *state != ready || decodeClosed(req.Params, &call) != nil {
			return nil, errUnavailable
		}
		return callTool(ctx, client, configuredOrigin, call), nil
	default:
		return nil, errUnavailable
	}
}

type toolCall struct {
	Name      string          `json:"name"`
	Arguments json.RawMessage `json:"arguments"`
	Metadata  json.RawMessage `json:"_meta,omitempty"`
}

func listTools() (any, error) {
	type toolDescription struct {
		Name        string          `json:"name"`
		Description string          `json:"description"`
		InputSchema json.RawMessage `json:"inputSchema"`
	}
	var catalog struct {
		Tools []struct {
			toolDescription
			ReadOnly    bool  `json:"readOnly"`
			Destructive *bool `json:"destructive,omitempty"`
			Idempotent  *bool `json:"idempotent,omitempty"`
		} `json:"tools"`
	}
	if err := json.Unmarshal(scientificcompute.Tools(), &catalog); err != nil {
		return nil, errUnavailable
	}
	type mcpTool struct {
		toolDescription
		Annotations map[string]bool `json:"annotations"`
	}
	tools := make([]mcpTool, 0, len(catalog.Tools))
	for _, tool := range catalog.Tools {
		annotations := map[string]bool{"readOnlyHint": tool.ReadOnly}
		if tool.Destructive != nil {
			annotations["destructiveHint"] = *tool.Destructive
		}
		if tool.Idempotent != nil {
			annotations["idempotentHint"] = *tool.Idempotent
		}
		tools = append(tools, mcpTool{tool.toolDescription, annotations})
	}
	return map[string]any{"tools": tools}, nil
}

func validRequestID(raw json.RawMessage) bool {
	if bytes.Equal(raw, []byte("null")) {
		return false
	}
	if raw[0] == '"' {
		var id string
		return json.Unmarshal(raw, &id) == nil && id != "" && len(id) <= 128
	}
	var id int64
	return json.Unmarshal(raw, &id) == nil
}

func decodeClosed(raw []byte, target any) error {
	raw = bytes.TrimSpace(raw)
	if len(raw) == 0 || raw[0] != '{' {
		return errUnavailable
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if decoder.Decode(target) != nil || !errors.Is(decoder.Decode(new(json.RawMessage)), io.EOF) {
		return errUnavailable
	}
	return nil
}
