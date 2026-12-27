package main

import (
	"context"
	"encoding/json"
	"math"
	"net/http"
	"strings"
	"unicode/utf8"
)

const (
	maxWorkspaces   = 128
	maxClusters     = 64
	maxAccelerators = 64
	maxModels       = 32
	maxJobsPerList  = 50
	maxNodes        = 100000
)

type overviewIdentity struct {
	Name               string   `json:"name"`
	Role               string   `json:"role"`
	WritableWorkspaces []string `json:"writable_workspaces"`
}

type acceleratorPool struct {
	Type        string `json:"type"`
	Available   *int   `json:"available"`
	Allocatable *int   `json:"allocatable"`
	Capacity    *int   `json:"capacity"`
}

type clusterCompute struct {
	Context          string            `json:"context"`
	Status           string            `json:"status"`
	NodesTotal       *int              `json:"nodes_total"`
	NodesReady       *int              `json:"nodes_ready"`
	NodesSchedulable *int              `json:"nodes_schedulable"`
	CPUTotal         *float64          `json:"cpu_total"`
	CPUFree          *float64          `json:"cpu_free"`
	MemoryTotalGB    *float64          `json:"memory_total_gb"`
	MemoryFreeGB     *float64          `json:"memory_free_gb"`
	Accelerators     []acceleratorPool `json:"accelerators"`
}

type computeSummary struct {
	Status   string           `json:"status"`
	Clusters []clusterCompute `json:"clusters"`
}

type modelSummary struct {
	ID        string `json:"id"`
	Available *bool  `json:"available"`
}

type jobCountsSummary struct {
	Queued    *int `json:"queued"`
	Running   *int `json:"running"`
	Succeeded *int `json:"succeeded"`
	Failed    *int `json:"failed"`
	Cancelled *int `json:"cancelled"`
}

type overviewResult struct {
	Identity  *overviewIdentity `json:"identity"`
	Compute   *computeSummary   `json:"compute"`
	Models    []modelSummary    `json:"models"`
	JobCounts *jobCountsSummary `json:"job_counts"`
}

type jobListResult struct {
	Jobs    []jobResult `json:"jobs"`
	HasMore *bool       `json:"has_more"`
}

func requestOverview(ctx context.Context, client *http.Client, auth launchAuthorization) toolResult {
	data, failure := requestLaunch(ctx, client, auth, http.MethodGet, overviewRoute, nil, http.StatusOK, maxOverviewBytes)
	if failure != "" {
		return toolError(failure)
	}
	var overview overviewResult
	if json.Unmarshal(data, &overview) != nil || !overview.valid() {
		return toolError("Launch returned an invalid overview response.")
	}
	return toolResult{Content: []textContent{}, Structured: overview}
}

func requestJobList(ctx context.Context, client *http.Client, auth launchAuthorization) toolResult {
	data, failure := requestLaunch(ctx, client, auth, http.MethodGet, jobRoute, nil, http.StatusOK, maxJobListBytes)
	if failure != "" {
		return toolError(failure)
	}
	var list jobListResult
	if json.Unmarshal(data, &list) != nil || !list.valid() {
		return toolError("Launch returned an invalid job list response.")
	}
	return toolResult{Content: []textContent{}, Structured: list}
}

func (o overviewResult) valid() bool {
	if o.Identity == nil || !o.Identity.valid() ||
		o.Compute == nil || !o.Compute.valid() ||
		o.Models == nil || len(o.Models) > maxModels ||
		o.JobCounts == nil || !o.JobCounts.valid() {
		return false
	}
	seenModels := make(map[string]bool, len(o.Models))
	for _, model := range o.Models {
		if !validLabel(model.ID, 64) || model.Available == nil || seenModels[model.ID] {
			return false
		}
		seenModels[model.ID] = true
	}
	return true
}

func (i overviewIdentity) valid() bool {
	if !validLabel(i.Name, 256) || i.WritableWorkspaces == nil || len(i.WritableWorkspaces) > maxWorkspaces {
		return false
	}
	switch i.Role {
	case "admin", "user":
	default:
		return false
	}
	seen := make(map[string]bool, len(i.WritableWorkspaces))
	for _, ws := range i.WritableWorkspaces {
		if !validLabel(ws, 128) || seen[ws] {
			return false
		}
		seen[ws] = true
	}
	return true
}

func (c computeSummary) valid() bool {
	if c.Clusters == nil || len(c.Clusters) > maxClusters {
		return false
	}
	switch c.Status {
	case "ready", "partial", "unavailable":
	case "no_workspace":
		if len(c.Clusters) != 0 {
			return false
		}
	default:
		return false
	}
	seen := make(map[string]bool, len(c.Clusters))
	for _, cluster := range c.Clusters {
		if !cluster.valid() || seen[cluster.Context] {
			return false
		}
		seen[cluster.Context] = true
	}
	return true
}

func (c clusterCompute) valid() bool {
	if !validLabel(c.Context, 256) || c.Accelerators == nil || len(c.Accelerators) > maxAccelerators {
		return false
	}
	switch c.Status {
	case "ready", "unavailable":
	default:
		return false
	}
	if c.NodesTotal == nil || c.NodesReady == nil || c.NodesSchedulable == nil ||
		*c.NodesTotal < 0 || *c.NodesTotal > maxNodes ||
		*c.NodesReady < 0 || *c.NodesReady > *c.NodesTotal ||
		*c.NodesSchedulable < 0 || *c.NodesSchedulable > *c.NodesReady {
		return false
	}
	if !validOptionalFloat(c.CPUTotal) || !validOptionalFloat(c.CPUFree) ||
		!validOptionalFloat(c.MemoryTotalGB) || !validOptionalFloat(c.MemoryFreeGB) {
		return false
	}
	seen := make(map[string]bool, len(c.Accelerators))
	for _, pool := range c.Accelerators {
		if !validLabel(pool.Type, 128) || seen[pool.Type] ||
			!validOptionalInt(pool.Available) || !validOptionalInt(pool.Allocatable) || !validOptionalInt(pool.Capacity) {
			return false
		}
		seen[pool.Type] = true
	}
	return true
}

func (c jobCountsSummary) valid() bool {
	for _, value := range []*int{c.Queued, c.Running, c.Succeeded, c.Failed, c.Cancelled} {
		if value == nil || *value < 0 {
			return false
		}
	}
	return true
}

func (l jobListResult) valid() bool {
	if l.Jobs == nil || len(l.Jobs) > maxJobsPerList || l.HasMore == nil {
		return false
	}
	seen := make(map[string]bool, len(l.Jobs))
	for _, job := range l.Jobs {
		if !job.valid("") || seen[job.ID] {
			return false
		}
		seen[job.ID] = true
	}
	return true
}

func validLabel(raw string, maxRunes int) bool {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || trimmed != raw || !utf8.ValidString(raw) || utf8.RuneCountInString(raw) > maxRunes {
		return false
	}
	for _, ch := range raw {
		if ch < 0x20 || ch == 0x7f {
			return false
		}
	}
	return true
}

func validOptionalFloat(value *float64) bool {
	if value == nil {
		return true
	}
	return !math.IsNaN(*value) && !math.IsInf(*value, 0) && *value >= 0
}

func validOptionalInt(value *int) bool {
	return value == nil || *value >= 0
}
