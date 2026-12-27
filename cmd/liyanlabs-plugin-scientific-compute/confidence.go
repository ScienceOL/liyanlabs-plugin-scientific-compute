package main

import (
	"context"
	"math"
	"net/http"
)

type confidence struct {
	MeanPLDDT       *float64   `json:"mean_plddt"`
	PerResiduePLDDT []*float64 `json:"per_residue_plddt"`
}

func downloadConfidence(ctx context.Context, client *http.Client, auth launchAuthorization, jobID string) toolResult {
	path := jobRoute + "/" + jobID + "/artifacts/" + confidenceID
	data, failure := requestLaunch(ctx, client, auth, http.MethodGet, path, nil, http.StatusOK, maxConfidence)
	if failure != "" {
		return toolError(failure)
	}
	var scores confidence
	if decodeClosed(data, &scores) != nil || !scores.valid() {
		return toolError("Launch returned invalid confidence scores.")
	}
	return toolResult{Content: []textContent{}, Structured: struct {
		JobID      string     `json:"job_id"`
		ArtifactID string     `json:"artifact_id"`
		Confidence confidence `json:"confidence"`
	}{JobID: jobID, ArtifactID: confidenceID, Confidence: scores}}
}

func (c confidence) valid() bool {
	count := len(c.PerResiduePLDDT)
	if c.MeanPLDDT == nil || *c.MeanPLDDT < 0 || *c.MeanPLDDT > 100 || count < 16 || count > 400 {
		return false
	}
	var sum float64
	for _, score := range c.PerResiduePLDDT {
		if score == nil || *score < 0 || *score > 100 {
			return false
		}
		sum += *score
	}
	return math.Abs(sum/float64(count)-*c.MeanPLDDT) <= 0.01
}
