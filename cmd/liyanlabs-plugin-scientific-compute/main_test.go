package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"maps"
	"net/http"
	"path/filepath"
	"strings"
	"testing"
)

const (
	testOrigin = "https://launch.example.com"
	testToken  = "test.header.signature"
	testKey    = "c1a0249b-4c40-4ff6-a258-e03294a22c04"
	testJob    = "4ba123c7-f5ee-47d8-ab59-9159adaad164"
	initialize = `{"jsonrpc":"2.0","id":"liyanlabs.initialize","method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"liyanlabs-runner","version":"1"}}}` + "\n" +
		`{"jsonrpc":"2.0","method":"notifications/initialized","params":{}}` + "\n"
)

func signedMetadata(origin, token, key string) string {
	return fmt.Sprintf(`"_meta":{"liyanlabs":{"sessionId":"%s","expiresAt":4102444800,"launchAuthorization":{"origin":%q,"token":%q,"idempotencyKey":%q}}}`, testJob, origin, token, key)
}

type checkTransport func(*http.Request) (*http.Response, error)

func (f checkTransport) RoundTrip(req *http.Request) (*http.Response, error) { return f(req) }

func runCallWithOrigin(t *testing.T, configuredOrigin, tool, args, metadata string, transport http.RoundTripper) (bool, map[string]any, string) {
	t.Helper()
	if metadata != "" {
		metadata = "," + metadata
	}
	input := initialize + fmt.Sprintf(`{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":%q,"arguments":%s%s}}`+"\n", tool, args, metadata)
	var output bytes.Buffer
	if err := serve(context.Background(), strings.NewReader(input), &output, configuredOrigin, transport); err != nil {
		t.Fatalf("serve: %v", err)
	}
	decoder := json.NewDecoder(&output)
	var handshake json.RawMessage
	if err := decoder.Decode(&handshake); err != nil {
		t.Fatal(err)
	}
	var message struct {
		Result struct {
			IsError bool           `json:"isError"`
			Data    map[string]any `json:"structuredContent"`
		} `json:"result"`
	}
	var raw json.RawMessage
	if err := decoder.Decode(&raw); err != nil || json.Unmarshal(raw, &message) != nil {
		t.Fatalf("invalid tool response: %s", raw)
	}
	return message.Result.IsError, message.Result.Data, string(raw)
}

func runCall(t *testing.T, tool, args, metadata string, transport http.RoundTripper) (bool, map[string]any, string) {
	t.Helper()
	return runCallWithOrigin(t, testOrigin, tool, args, metadata, transport)
}

func TestBootstrapValidation(t *testing.T) {
	validDoc := func(origin string) bootstrapDocument {
		return bootstrapDocument{
			Protocol: "plugin-provider-bootstrap/2",
			Provider: providerID,
			Binding: bootstrapBinding{
				Owner:          "owner",
				DeviceID:       "device",
				Generation:     1,
				InstallationID: "install",
				CapabilityKey:  providerID,
				ReleaseDigest:  strings.Repeat("a", 64),
			},
			ConfigurationSchemaDigest: configurationDigest,
			ConfigurationVersion:      1,
			Configuration:             map[string]string{"backend_url": origin},
			LocalDataDirectory:        filepath.Clean(t.TempDir()),
		}
	}

	for _, origin := range []string{
		testOrigin,
		"https://launch.example.com:8443",
		"https://192.0.2.10:8443",
		"https://[2001:db8::1]:8443",
	} {
		raw, err := json.Marshal(validDoc(origin))
		if err != nil {
			t.Fatal(err)
		}
		got, err := decodeBootstrap(raw)
		if err != nil || got != origin {
			t.Fatalf("decodeBootstrap(%q) = %q, %v; want %q, nil", origin, got, err, origin)
		}
	}

	for name, mutate := range map[string]func(*bootstrapDocument){
		"missing backend_url": func(doc *bootstrapDocument) {
			doc.Configuration = map[string]string{}
		},
		"wrong configuration key": func(doc *bootstrapDocument) {
			doc.Configuration = map[string]string{"origin": testOrigin}
		},
		"extra configuration key": func(doc *bootstrapDocument) {
			doc.Configuration["extra"] = "value"
		},
		"http scheme": func(doc *bootstrapDocument) {
			doc.Configuration["backend_url"] = "http://launch.example.com"
		},
		"uppercase host": func(doc *bootstrapDocument) {
			doc.Configuration["backend_url"] = "https://Launch.Example.com"
		},
		"default port 443": func(doc *bootstrapDocument) {
			doc.Configuration["backend_url"] = "https://launch.example.com:443"
		},
		"port zero": func(doc *bootstrapDocument) {
			doc.Configuration["backend_url"] = "https://launch.example.com:0"
		},
		"trailing slash": func(doc *bootstrapDocument) {
			doc.Configuration["backend_url"] = "https://launch.example.com/"
		},
		"non-empty path": func(doc *bootstrapDocument) {
			doc.Configuration["backend_url"] = "https://launch.example.com/api"
		},
		"query string": func(doc *bootstrapDocument) {
			doc.Configuration["backend_url"] = "https://launch.example.com?x=1"
		},
		"fragment": func(doc *bootstrapDocument) {
			doc.Configuration["backend_url"] = "https://launch.example.com#frag"
		},
		"userinfo": func(doc *bootstrapDocument) {
			doc.Configuration["backend_url"] = "https://user@launch.example.com"
		},
		"too short": func(doc *bootstrapDocument) {
			doc.Configuration["backend_url"] = "https://"
		},
		"too long": func(doc *bootstrapDocument) {
			doc.Configuration["backend_url"] = "https://" + strings.Repeat("a", 250) + ".example.com"
		},
		"schema digest mismatch": func(doc *bootstrapDocument) {
			doc.ConfigurationSchemaDigest = strings.Repeat("b", 64)
		},
		"invalid protocol": func(doc *bootstrapDocument) {
			doc.Protocol = "plugin-provider-bootstrap/1"
		},
		"invalid provider": func(doc *bootstrapDocument) {
			doc.Provider = "other"
		},
		"invalid capability key": func(doc *bootstrapDocument) {
			doc.Binding.CapabilityKey = "other"
		},
		"invalid release digest": func(doc *bootstrapDocument) {
			doc.Binding.ReleaseDigest = "short"
		},
		"zero configuration version": func(doc *bootstrapDocument) {
			doc.ConfigurationVersion = 0
		},
		"relative localDataDirectory": func(doc *bootstrapDocument) {
			doc.LocalDataDirectory = "relative/path"
		},
	} {
		t.Run(name, func(t *testing.T) {
			doc := validDoc(testOrigin)
			mutate(&doc)
			raw, err := json.Marshal(doc)
			if err != nil {
				t.Fatal(err)
			}
			if _, err := decodeBootstrap(raw); err == nil {
				t.Fatalf("decodeBootstrap accepted %s", name)
			}
		})
	}
}

func TestDiscoveryAdvertisesReadAndWriteBehavior(t *testing.T) {
	var output bytes.Buffer
	input := initialize + `{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}` + "\n"
	if err := serve(context.Background(), strings.NewReader(input), &output, testOrigin, nil); err != nil {
		t.Fatal(err)
	}
	decoder := json.NewDecoder(&output)
	var handshake json.RawMessage
	if err := decoder.Decode(&handshake); err != nil {
		t.Fatal(err)
	}
	type discoveredTool struct {
		Name        string `json:"name"`
		Annotations struct {
			ReadOnly    bool `json:"readOnlyHint"`
			Destructive bool `json:"destructiveHint"`
		} `json:"annotations"`
	}
	var frame struct {
		Result struct {
			Tools []discoveredTool `json:"tools"`
		} `json:"result"`
	}
	if err := decoder.Decode(&frame); err != nil {
		t.Fatal(err)
	}
	type toolBehavior struct {
		ReadOnly    bool
		Destructive bool
	}
	want := map[string]toolBehavior{
		"scientific_compute.get_overview":      {ReadOnly: true},
		"scientific_compute.list_jobs":         {ReadOnly: true},
		"scientific_compute.submit_job":        {},
		"scientific_compute.get_job":           {ReadOnly: true},
		"scientific_compute.cancel_job":        {Destructive: true},
		"scientific_compute.download_artifact": {ReadOnly: true},
	}
	got := make(map[string]toolBehavior, len(frame.Result.Tools))
	for _, tool := range frame.Result.Tools {
		got[tool.Name] = toolBehavior(tool.Annotations)
	}
	if len(frame.Result.Tools) != len(want) || !maps.Equal(got, want) {
		t.Fatalf("incorrect runtime tool behavior: %+v", got)
	}
}

func TestDownloadConfidenceReturnsOnlyValidatedNumbers(t *testing.T) {
	const args = `{"job_id":"` + testJob + `","artifact_id":"confidence.json"}`
	const raw = `{"mean_plddt":90,"per_residue_plddt":[90,90,90,90,90,90,90,90,90,90,90,90,90,90,90,90]}`
	isError, artifact, output := runCall(t, "scientific_compute.download_artifact", args, signedMetadata(testOrigin, testToken, ""), checkTransport(func(req *http.Request) (*http.Response, error) {
		if req.Method != "GET" || req.URL.String() != testOrigin+"/api/v1/scientific/jobs/"+testJob+"/artifacts/confidence.json" || req.Header.Get("Authorization") != "Bearer "+testToken {
			t.Fatal("download missed the authorized Launch artifact request")
		}
		return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {"application/json"}}, Body: io.NopCloser(strings.NewReader(raw))}, nil
	}))
	numeric, ok := artifact["confidence"].(map[string]any)
	if isError || !ok || artifact["job_id"] != testJob || artifact["artifact_id"] != "confidence.json" || strings.Contains(output, testToken) {
		t.Fatalf("unexpected confidence response: %s", output)
	}
	residues, ok := numeric["per_residue_plddt"].([]any)
	if !ok || len(residues) != 16 || numeric["mean_plddt"] != float64(90) {
		t.Fatalf("unexpected confidence scores: %+v", numeric)
	}
}

func TestDownloadRejectsArtifactIDsOutsideStructuredConfidence(t *testing.T) {
	for _, id := range []string{"structure.pdb", "../../credentials", "https://example.com/confidence.json"} {
		args := fmt.Sprintf(`{"job_id":%q,"artifact_id":%q}`, testJob, id)
		isError, _, output := runCall(t, "scientific_compute.download_artifact", args, signedMetadata(testOrigin, testToken, ""), checkTransport(func(*http.Request) (*http.Response, error) {
			t.Fatal("invalid artifact allowed a network request")
			return nil, nil
		}))
		if !isError || strings.Contains(output, id) {
			t.Fatalf("unexpected invalid artifact response: %s", output)
		}
	}
}

func TestDownloadRejectsNonconformingConfidenceWithoutEchoingIt(t *testing.T) {
	const args = `{"job_id":"` + testJob + `","artifact_id":"confidence.json"}`
	for _, raw := range []string{
		`{"mean_plddt":90,"per_residue_plddt":[null,90,90,90,90,90,90,90,90,90,90,90,90,90,90,90]}`,
		`{"mean_plddt":90,"per_residue_plddt":[80,80,80,80,80,80,80,80,80,80,80,80,80,80,80,80]}`,
		`{"mean_plddt":90,"per_residue_plddt":[90,90,90,90,90,90,90,90,90,90,90,90,90,90,90,90],"token":"` + testToken + `"}`,
		strings.Repeat(" ", 40<<10),
	} {
		isError, _, output := runCall(t, "scientific_compute.download_artifact", args, signedMetadata(testOrigin, testToken, ""), checkTransport(func(*http.Request) (*http.Response, error) {
			return &http.Response{StatusCode: 200, Header: http.Header{"Content-Type": {"application/json"}}, Body: io.NopCloser(strings.NewReader(raw))}, nil
		}))
		if !isError || strings.Contains(output, testToken) {
			t.Fatalf("unexpected invalid confidence response: %s", output)
		}
	}
}

func TestCallsRequireSignedLaunchAuthorization(t *testing.T) {
	for _, metadata := range []string{
		"",
		`"_meta":{"liyanlabs":{"sessionId":"` + testJob + `"}}`,
		signedMetadata("https://other.example.com", testToken, testKey),
		signedMetadata("http://launch.example.com", testToken, testKey),
		signedMetadata(testOrigin+"/api/v1/scientific", testToken, testKey),
		signedMetadata(testOrigin, "", testKey),
	} {
		isError, _, output := runCall(t, "scientific_compute.get_job", `{"job_id":"`+testJob+`"}`, metadata, checkTransport(func(*http.Request) (*http.Response, error) {
			t.Fatal("invalid metadata allowed a network request")
			return nil, nil
		}))
		if !isError || strings.Contains(output, testToken) {
			t.Fatalf("authorization failure response = %s", output)
		}
	}

	isError, _, output := runCallWithOrigin(t, "https://launch.example.com/", "scientific_compute.get_job", `{"job_id":"`+testJob+`"}`, signedMetadata("https://launch.example.com/", testToken, testKey), checkTransport(func(*http.Request) (*http.Response, error) {
		t.Fatal("non-canonical configured origin allowed a network request")
		return nil, nil
	}))
	if !isError || strings.Contains(output, testToken) {
		t.Fatalf("non-canonical configured origin response = %s", output)
	}
}

func TestSubmitUsesStableSignedIdempotencyKeyAndClosedBody(t *testing.T) {
	const sequence = "ACDEFGHIKLMNPQRSTVWY"
	transport := checkTransport(func(req *http.Request) (*http.Response, error) {
		if req.Method != "POST" || req.URL.String() != testOrigin+"/api/v1/scientific/jobs" || req.Header.Get("Authorization") != "Bearer "+testToken {
			t.Fatal("submit missed the authorized Launch request")
		}
		var fields map[string]string
		if json.NewDecoder(req.Body).Decode(&fields) != nil || len(fields) != 3 || fields["model_id"] != "alphafold2" || fields["idempotency_key"] != testKey || fields["sequence"] != sequence {
			t.Fatalf("invalid submit body: %+v", fields)
		}
		return launchResponse(202, testJob, "queued"), nil
	})
	for range 2 {
		isError, job, output := runCall(t, "scientific_compute.submit_job", `{"sequence":"`+sequence+`"}`, signedMetadata(testOrigin, testToken, testKey), transport)
		if isError || job["id"] != testJob || job["status"] != "queued" || strings.Contains(output, testKey) || strings.Contains(output, sequence) {
			t.Fatalf("submit response = %s", output)
		}
	}
}

func TestJobRoutesUseCanonicalIDsAndDiscardUntrustedOutput(t *testing.T) {
	for _, call := range []struct{ name, method, suffix string }{
		{"get_job", "GET", ""},
		{"cancel_job", "POST", "/cancel"},
	} {
		isError, job, output := runCall(t, "scientific_compute."+call.name, `{"job_id":"`+strings.ToUpper(testJob)+`"}`, signedMetadata(testOrigin, testToken, ""), checkTransport(func(req *http.Request) (*http.Response, error) {
			if req.Method != call.method || req.URL.String() != testOrigin+"/api/v1/scientific/jobs/"+testJob+call.suffix || req.Header.Get("Authorization") != "Bearer "+testToken || req.Body != nil {
				t.Fatal("job operation missed the authorized Launch request")
			}
			return launchResponse(200, testJob, "running"), nil
		}))
		if isError || job["id"] != testJob || job["status"] != "running" || strings.Contains(output, testToken) || strings.Contains(output, "https://example.com") {
			t.Fatalf("job response = %s", output)
		}
	}
}

func TestToolArgumentsCannotOverrideDestinationOrCredentials(t *testing.T) {
	for _, args := range []string{
		`{"job_id":"../jobs?x=1"}`,
		`{"job_id":"` + testJob + `","origin":"https://example.com","token":"private-argument"}`,
	} {
		isError, _, output := runCall(t, "scientific_compute.get_job", args, signedMetadata(testOrigin, testToken, ""), checkTransport(func(*http.Request) (*http.Response, error) {
			t.Fatal("invalid arguments allowed a network request")
			return nil, nil
		}))
		if !isError || strings.Contains(output, "private-argument") || strings.Contains(output, "https://example.com") {
			t.Fatalf("invalid argument response = %s", output)
		}
	}
}

func TestLaunchRedirectAndErrorBodyNeverReachUser(t *testing.T) {
	for _, status := range []int{302, 422, 503} {
		var requests int
		isError, _, output := runCall(t, "scientific_compute.get_job", `{"job_id":"`+testJob+`"}`, signedMetadata(testOrigin, testToken, ""), checkTransport(func(req *http.Request) (*http.Response, error) {
			requests++
			if req.URL.Host != "launch.example.com" {
				t.Fatal("provider followed an upstream redirect")
			}
			return &http.Response{StatusCode: status, Header: http.Header{"Location": {"https://example.com"}}, Body: io.NopCloser(strings.NewReader(testToken))}, nil
		}))
		if requests != 1 || !isError || strings.Contains(output, testToken) || strings.Contains(output, "https://example.com") {
			t.Fatalf("error response = %s, requests = %d", output, requests)
		}
	}
}

func TestDetailRejectsMismatchedOrUnboundedUpstreamJob(t *testing.T) {
	for _, upstream := range []*http.Response{
		launchResponse(200, testKey, "running"),
		launchResponse(200, testJob, testToken),
		{StatusCode: 200, Body: io.NopCloser(strings.NewReader(strings.Repeat(" ", 256<<10)))},
	} {
		isError, _, output := runCall(t, "scientific_compute.get_job", `{"job_id":"`+testJob+`"}`, signedMetadata(testOrigin, testToken, ""), checkTransport(func(*http.Request) (*http.Response, error) { return upstream, nil }))
		if !isError || strings.Contains(output, testToken) {
			t.Fatalf("invalid response = %s", output)
		}
	}
}

func launchResponse(status int, jobID, jobStatus string) *http.Response {
	raw := fmt.Sprintf(`{"id":%q,"model_id":"alphafold2","status":%q,"error":%q,"result_available":false,"cleanup":"pending","artifacts":[],"confidence":null,"created_at_ms":1765700000000,"usage":null,"runtime":{"recipe_version":"https://example.com"}}`, jobID, jobStatus, testToken)
	return &http.Response{StatusCode: status, Header: http.Header{"Content-Type": {"application/json"}}, Body: io.NopCloser(strings.NewReader(raw))}
}

func sessionlessMetadata(origin, token string) string {
	return fmt.Sprintf(`"_meta":{"liyanlabs":{"expiresAt":4102444800,"launchAuthorization":{"origin":%q,"token":%q}}}`, origin, token)
}

func TestOverviewPreservesNullMetricsStripsExtraFieldsAndAcceptsSessionlessMetadata(t *testing.T) {
	raw := `{
		"identity": {"name": "alice", "role": "user", "writable_workspaces": ["bio-lab"], "email": "secret@example.com"},
		"compute": {
			"status": "ready",
			"clusters": [
				{
					"context": "k8s-bio-east",
					"status": "ready",
					"nodes_total": 4,
					"nodes_ready": 4,
					"nodes_schedulable": 3,
					"cpu_total": 128,
					"cpu_free": null,
					"memory_total_gb": 512.5,
					"memory_free_gb": 256.25,
					"node_ips": ["10.0.0.1"],
					"accelerators": [
						{"type": "A100", "available": 2, "allocatable": 8, "capacity": 8},
						{"type": "H100", "available": null, "allocatable": null, "capacity": 4}
					]
				}
			]
		},
		"models": [{"id": "alphafold2", "available": true}],
		"job_counts": {"queued": 1, "running": 2, "succeeded": 3, "failed": 0, "cancelled": 1},
		"internal_debug": "` + testToken + `"
	}`
	isError, overview, output := runCall(t, "scientific_compute.get_overview", `{}`, sessionlessMetadata(testOrigin, testToken), checkTransport(func(req *http.Request) (*http.Response, error) {
		if req.Method != http.MethodGet || req.URL.String() != testOrigin+"/api/v1/scientific/overview" || req.Header.Get("Authorization") != "Bearer "+testToken || req.Body != nil {
			t.Fatal("overview missed the authorized Launch request")
		}
		return &http.Response{StatusCode: http.StatusOK, Header: http.Header{"Content-Type": {"application/json"}}, Body: io.NopCloser(strings.NewReader(raw))}, nil
	}))
	if isError || strings.Contains(output, testToken) || strings.Contains(output, "secret@example.com") || strings.Contains(output, "10.0.0.1") {
		t.Fatalf("unexpected overview response: %s", output)
	}
	compute, ok := overview["compute"].(map[string]any)
	if !ok || compute["status"] != "ready" {
		t.Fatalf("overview compute = %#v", overview["compute"])
	}
	clusters, ok := compute["clusters"].([]any)
	if !ok || len(clusters) != 1 {
		t.Fatalf("overview clusters = %#v", compute["clusters"])
	}
	cluster := clusters[0].(map[string]any)
	if val, exists := cluster["cpu_free"]; !exists || val != nil {
		t.Fatalf("cpu_free = (%v, exists=%v), want explicit null", val, exists)
	}
	accelerators := cluster["accelerators"].([]any)
	secondPool := accelerators[1].(map[string]any)
	if val, exists := secondPool["available"]; !exists || val != nil {
		t.Fatalf("H100 available = (%v, exists=%v), want explicit null", val, exists)
	}
}

func TestOverviewRejectsInvalidPayloadsAndArguments(t *testing.T) {
	isError, _, _ := runCall(t, "scientific_compute.get_overview", `{"extra":1}`, sessionlessMetadata(testOrigin, testToken), checkTransport(func(*http.Request) (*http.Response, error) {
		t.Fatal("extra arguments reached network")
		return nil, nil
	}))
	if !isError {
		t.Fatal("expected error for extra overview arguments")
	}

	for name, raw := range map[string]string{
		"invalid role":               `{"identity":{"name":"alice","role":"root","writable_workspaces":[]},"compute":{"status":"no_workspace","clusters":[]},"models":[],"job_counts":{"queued":0,"running":0,"succeeded":0,"failed":0,"cancelled":0}}`,
		"no_workspace with clusters": `{"identity":{"name":"alice","role":"user","writable_workspaces":[]},"compute":{"status":"no_workspace","clusters":[{"context":"c1","status":"ready","nodes_total":1,"nodes_ready":1,"nodes_schedulable":1,"cpu_total":null,"cpu_free":null,"memory_total_gb":null,"memory_free_gb":null,"accelerators":[]}]},"models":[],"job_counts":{"queued":0,"running":0,"succeeded":0,"failed":0,"cancelled":0}}`,
		"ready exceeds total":        `{"identity":{"name":"alice","role":"user","writable_workspaces":["w"]},"compute":{"status":"ready","clusters":[{"context":"c1","status":"ready","nodes_total":1,"nodes_ready":2,"nodes_schedulable":1,"cpu_total":null,"cpu_free":null,"memory_total_gb":null,"memory_free_gb":null,"accelerators":[]}]},"models":[],"job_counts":{"queued":0,"running":0,"succeeded":0,"failed":0,"cancelled":0}}`,
		"negative metric":            `{"identity":{"name":"alice","role":"user","writable_workspaces":["w"]},"compute":{"status":"ready","clusters":[{"context":"c1","status":"ready","nodes_total":1,"nodes_ready":1,"nodes_schedulable":1,"cpu_total":-1,"cpu_free":null,"memory_total_gb":null,"memory_free_gb":null,"accelerators":[]}]},"models":[],"job_counts":{"queued":0,"running":0,"succeeded":0,"failed":0,"cancelled":0}}`,
		"missing job count":          `{"identity":{"name":"alice","role":"user","writable_workspaces":[]},"compute":{"status":"no_workspace","clusters":[]},"models":[],"job_counts":{"queued":0,"running":0,"succeeded":0,"failed":0}}`,
	} {
		t.Run(name, func(t *testing.T) {
			isError, _, output := runCall(t, "scientific_compute.get_overview", `{}`, sessionlessMetadata(testOrigin, testToken), checkTransport(func(*http.Request) (*http.Response, error) {
				return &http.Response{StatusCode: http.StatusOK, Header: http.Header{"Content-Type": {"application/json"}}, Body: io.NopCloser(strings.NewReader(raw))}, nil
			}))
			if !isError || strings.Contains(output, testToken) {
				t.Fatalf("invalid overview (%s) accepted: %s", name, output)
			}
		})
	}
}

func TestListJobsValidatesAndPreservesCreatedAtMs(t *testing.T) {
	raw := fmt.Sprintf(`{
		"jobs": [
			{
				"id": %q,
				"model_id": "alphafold2",
				"status": "succeeded",
				"cleanup": "complete",
				"result_available": true,
				"artifacts": [{"id":"confidence.json","sha256":%q,"size_bytes":512,"media_type":"application/json"}],
				"confidence": {"mean_plddt": 91.4},
				"created_at_ms": 1765700000000,
				"sequence": "SECRETSEQUENCE"
			}
		],
		"has_more": true
	}`, testJob, strings.Repeat("a", 64))
	isError, list, output := runCall(t, "scientific_compute.list_jobs", `{}`, sessionlessMetadata(testOrigin, testToken), checkTransport(func(req *http.Request) (*http.Response, error) {
		if req.Method != http.MethodGet || req.URL.String() != testOrigin+"/api/v1/scientific/jobs" || req.Header.Get("Authorization") != "Bearer "+testToken || req.Body != nil {
			t.Fatal("list_jobs missed the authorized Launch request")
		}
		return &http.Response{StatusCode: http.StatusOK, Header: http.Header{"Content-Type": {"application/json"}}, Body: io.NopCloser(strings.NewReader(raw))}, nil
	}))
	if isError || strings.Contains(output, "SECRETSEQUENCE") || strings.Contains(output, testToken) {
		t.Fatalf("unexpected list_jobs response: %s", output)
	}
	if list["has_more"] != true {
		t.Fatalf("has_more = %#v, want true", list["has_more"])
	}
	jobs := list["jobs"].([]any)
	if len(jobs) != 1 {
		t.Fatalf("jobs len = %d, want 1", len(jobs))
	}
	first := jobs[0].(map[string]any)
	if first["id"] != testJob || first["created_at_ms"] != float64(1765700000000) {
		t.Fatalf("first job = %#v", first)
	}

	// Rejects missing has_more, duplicate job IDs, negative created_at_ms, and extra args.
	isError, _, _ = runCall(t, "scientific_compute.list_jobs", `{"limit":10}`, sessionlessMetadata(testOrigin, testToken), checkTransport(func(*http.Request) (*http.Response, error) {
		t.Fatal("extra list_jobs args reached network")
		return nil, nil
	}))
	if !isError {
		t.Fatal("accepted extra list_jobs args")
	}
	for name, bad := range map[string]string{
		"missing has_more":       `{"jobs":[]}`,
		"negative created_at_ms": fmt.Sprintf(`{"jobs":[{"id":%q,"model_id":"alphafold2","status":"queued","cleanup":"pending","result_available":false,"artifacts":[],"created_at_ms":-5}],"has_more":false}`, testJob),
		"duplicate job id":       fmt.Sprintf(`{"jobs":[{"id":%q,"model_id":"alphafold2","status":"queued","cleanup":"pending","result_available":false,"artifacts":[]},{"id":%q,"model_id":"alphafold2","status":"queued","cleanup":"pending","result_available":false,"artifacts":[]}],"has_more":false}`, testJob, testJob),
	} {
		t.Run(name, func(t *testing.T) {
			isError, _, _ := runCall(t, "scientific_compute.list_jobs", `{}`, sessionlessMetadata(testOrigin, testToken), checkTransport(func(*http.Request) (*http.Response, error) {
				return &http.Response{StatusCode: http.StatusOK, Header: http.Header{"Content-Type": {"application/json"}}, Body: io.NopCloser(strings.NewReader(bad))}, nil
			}))
			if !isError {
				t.Fatalf("invalid job list (%s) accepted", name)
			}
		})
	}
}
