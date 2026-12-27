package main

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"math"
	"net/http"
	"net/netip"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"
)

const (
	overviewRoute    = "/api/v1/scientific/overview"
	jobRoute         = "/api/v1/scientific/jobs"
	modelID          = "alphafold2"
	maxOverviewBytes = 256 << 10
	maxJobListBytes  = 512 << 10
	maxJobBytes      = 128 << 10
	maxArtifactBytes = 4 << 20
	confidenceID     = "confidence.json"
	maxConfidence    = 32 << 10
)

var (
	uuidPattern   = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)
	digestPattern = regexp.MustCompile(`^[0-9a-f]{64}$`)
	tokenPattern  = regexp.MustCompile(`^[A-Za-z0-9._-]+$`)
)

type launchAuthorization struct {
	Origin         string `json:"origin"`
	Token          string `json:"token"`
	IdempotencyKey string `json:"idempotencyKey,omitempty"`
}

func decodeAuthorization(raw json.RawMessage, configuredOrigin string) (launchAuthorization, bool) {
	var metadata struct {
		LiyanLabs struct {
			Authorization json.RawMessage `json:"launchAuthorization"`
		} `json:"liyanlabs"`
	}
	var auth launchAuthorization
	// The Runner constructs metadata from the authenticated invocation. Model
	// arguments are decoded separately and cannot supply authorization fields.
	if json.Unmarshal(raw, &metadata) != nil || decodeClosed(metadata.LiyanLabs.Authorization, &auth) != nil ||
		!canonicalHTTPSOrigin(configuredOrigin) || auth.Origin != configuredOrigin ||
		len(auth.Token) == 0 || len(auth.Token) > 4096 || !tokenPattern.MatchString(auth.Token) {
		return launchAuthorization{}, false
	}
	return auth, true
}

func canonicalHTTPSOrigin(raw string) bool {
	length := utf8.RuneCountInString(raw)
	if !utf8.ValidString(raw) || length < 8 || length > 256 || strings.ContainsAny(raw, "\x00\r\n\t ") {
		return false
	}
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" || parsed.User != nil ||
		parsed.Path != "" || parsed.RawPath != "" || parsed.RawQuery != "" || parsed.ForceQuery ||
		parsed.Fragment != "" || parsed.RawFragment != "" || parsed.String() != raw {
		return false
	}
	hostname := parsed.Hostname()
	if hostname == "" || hostname != strings.ToLower(hostname) {
		return false
	}
	var host string
	if address, err := netip.ParseAddr(hostname); err == nil {
		if address.Zone() != "" {
			return false
		}
		host = address.String()
		if address.Is6() {
			host = "[" + host + "]"
		}
	} else {
		if strings.HasPrefix(hostname, ".") || strings.HasSuffix(hostname, ".") || strings.Contains(hostname, "..") {
			return false
		}
		for _, ch := range hostname {
			if !(ch >= 'a' && ch <= 'z' || ch >= '0' && ch <= '9' || ch == '-' || ch == '.') {
				return false
			}
		}
		host = hostname
	}
	if port := parsed.Port(); port != "" {
		portNum, err := strconv.ParseUint(port, 10, 16)
		if err != nil || portNum == 0 || portNum == 443 || strconv.FormatUint(portNum, 10) != port {
			return false
		}
		host += ":" + port
	}
	return "https://"+host == raw
}

type toolResult struct {
	Content    []textContent `json:"content"`
	Structured any           `json:"structuredContent,omitempty"`
	IsError    bool          `json:"isError,omitempty"`
}

type textContent struct {
	Type string `json:"type"`
	Text string `json:"text"`
}

func toolError(message string) toolResult {
	return toolResult{Content: []textContent{{Type: "text", Text: message}}, IsError: true}
}

func callTool(ctx context.Context, client *http.Client, configuredOrigin string, call toolCall) toolResult {
	auth, ok := decodeAuthorization(call.Metadata, configuredOrigin)
	if !ok {
		return toolError("Scientific compute authorization is unavailable on this device.")
	}
	switch call.Name {
	case "scientific_compute.get_overview":
		if decodeClosed(call.Arguments, new(struct{})) != nil {
			return toolError("Overview does not accept arguments.")
		}
		return requestOverview(ctx, client, auth)
	case "scientific_compute.list_jobs":
		if decodeClosed(call.Arguments, new(struct{})) != nil {
			return toolError("Job listing does not accept arguments.")
		}
		return requestJobList(ctx, client, auth)
	case "scientific_compute.submit_job":
		var args struct {
			Sequence string `json:"sequence"`
		}
		if decodeClosed(call.Arguments, &args) != nil || strings.TrimSpace(args.Sequence) == "" || utf8.RuneCountInString(args.Sequence) > 16384 {
			return toolError("Provide one amino-acid sequence or FASTA entry.")
		}
		if !validUUID(auth.IdempotencyKey) {
			return toolError("Scientific compute submission authorization is unavailable on this device.")
		}
		body, err := json.Marshal(struct {
			IdempotencyKey string `json:"idempotency_key"`
			ModelID        string `json:"model_id"`
			Sequence       string `json:"sequence"`
		}{strings.ToLower(auth.IdempotencyKey), modelID, args.Sequence})
		if err != nil {
			return toolError("Could not encode the scientific compute job.")
		}
		return requestJob(ctx, client, auth, http.MethodPost, jobRoute, bytes.NewReader(body), http.StatusAccepted, "")
	case "scientific_compute.get_job", "scientific_compute.cancel_job":
		var args struct {
			JobID string `json:"job_id"`
		}
		if decodeClosed(call.Arguments, &args) != nil || !validUUID(args.JobID) {
			return toolError("Provide a valid Launch job ID.")
		}
		id := strings.ToLower(args.JobID)
		path := jobRoute + "/" + id
		if call.Name == "scientific_compute.cancel_job" {
			return requestJob(ctx, client, auth, http.MethodPost, path+"/cancel", nil, http.StatusOK, id)
		}
		return requestJob(ctx, client, auth, http.MethodGet, path, nil, http.StatusOK, id)
	case "scientific_compute.download_artifact":
		var args struct {
			JobID      string `json:"job_id"`
			ArtifactID string `json:"artifact_id"`
		}
		if decodeClosed(call.Arguments, &args) != nil || !validUUID(args.JobID) || args.ArtifactID != confidenceID {
			return toolError("Provide a valid Launch job ID and select confidence.json.")
		}
		return downloadConfidence(ctx, client, auth, strings.ToLower(args.JobID))
	default:
		return toolError("Unknown scientific compute tool.")
	}
}

func requestJob(ctx context.Context, client *http.Client, auth launchAuthorization, method, path string, body io.Reader, expectedStatus int, expectedID string) toolResult {
	data, failure := requestLaunch(ctx, client, auth, method, path, body, expectedStatus, maxJobBytes)
	if failure != "" {
		return toolError(failure)
	}
	var job jobResult
	if json.Unmarshal(data, &job) != nil || !job.valid(expectedID) {
		return toolError("Launch returned an invalid job response.")
	}
	return toolResult{Content: []textContent{}, Structured: job}
}

func requestLaunch(ctx context.Context, client *http.Client, auth launchAuthorization, method, path string, body io.Reader, expectedStatus int, maxBytes int64) ([]byte, string) {
	const unavailable = "Launch is unavailable on this device."
	req, err := http.NewRequestWithContext(ctx, method, auth.Origin+path, body)
	if err != nil {
		return nil, unavailable
	}
	req.Header.Set("Authorization", "Bearer "+auth.Token)
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	response, err := client.Do(req)
	if err != nil {
		return nil, unavailable
	}
	defer response.Body.Close()
	if response.StatusCode != expectedStatus {
		return nil, launchErrorMessage(response.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(response.Body, maxBytes+1))
	if err != nil || int64(len(data)) > maxBytes {
		return nil, "Launch returned an invalid response."
	}
	return data, ""
}

func launchErrorMessage(status int) string {
	switch status {
	case http.StatusUnauthorized, http.StatusForbidden:
		return "Launch did not authorize this operation."
	case http.StatusNotFound:
		return "Launch could not find the requested job."
	case http.StatusConflict:
		return "The requested operation conflicts with the current Launch job state."
	case http.StatusBadRequest, http.StatusUnprocessableEntity:
		return "Launch rejected the job input. Submit one FASTA entry or amino-acid sequence containing 16–400 standard residues."
	case http.StatusTooManyRequests:
		return "Launch is at its request limit. Try again later."
	default:
		return "Launch is unavailable on this device."
	}
}

func validUUID(value string) bool {
	return value != "00000000-0000-0000-0000-000000000000" && uuidPattern.MatchString(value)
}

// jobResult is an allowlist for model-facing data. The upstream response also
// includes free-form failure prose and the runtime recipe, which stay in Launch.
type jobResult struct {
	ID              string     `json:"id"`
	ModelID         string     `json:"model_id"`
	Status          string     `json:"status"`
	Cleanup         string     `json:"cleanup"`
	ResultAvailable *bool      `json:"result_available"`
	Artifacts       []artifact `json:"artifacts"`
	Confidence      *struct {
		MeanPLDDT *float64 `json:"mean_plddt"`
	} `json:"confidence,omitempty"`
	CreatedAtMs *int64 `json:"created_at_ms,omitempty"`
}

func (j jobResult) valid(expectedID string) bool {
	if !validUUID(j.ID) || expectedID != "" && j.ID != expectedID || j.ModelID != modelID ||
		j.ResultAvailable == nil || j.Artifacts == nil || len(j.Artifacts) > 3 {
		return false
	}
	switch j.Status {
	case "queued", "running", "succeeded", "failed", "cancelled":
	default:
		return false
	}
	switch j.Cleanup {
	case "pending", "complete", "unknown":
	default:
		return false
	}
	seen := make(map[string]bool, len(j.Artifacts))
	for _, artifact := range j.Artifacts {
		if !artifact.valid() || seen[artifact.ID] {
			return false
		}
		seen[artifact.ID] = true
	}
	if j.Confidence != nil {
		if j.Confidence.MeanPLDDT == nil || math.IsNaN(*j.Confidence.MeanPLDDT) ||
			math.IsInf(*j.Confidence.MeanPLDDT, 0) || *j.Confidence.MeanPLDDT < 0 || *j.Confidence.MeanPLDDT > 100 {
			return false
		}
	}
	if j.CreatedAtMs != nil && *j.CreatedAtMs < 0 {
		return false
	}
	return true
}

type artifact struct {
	ID        string `json:"id"`
	SHA256    string `json:"sha256"`
	SizeBytes int    `json:"size_bytes"`
	MediaType string `json:"media_type"`
}

func (a artifact) valid() bool {
	var mediaType string
	switch a.ID {
	case "structure.pdb":
		mediaType = "chemical/x-pdb"
	case confidenceID, "metadata.json":
		mediaType = "application/json"
	default:
		return false
	}
	return a.MediaType == mediaType && a.SizeBytes > 0 && a.SizeBytes <= maxArtifactBytes && digestPattern.MatchString(a.SHA256)
}
