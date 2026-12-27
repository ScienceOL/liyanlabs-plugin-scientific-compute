---
name: scientific-compute-usage
description: Submit, inspect, cancel, and read confidence scores for Launch scientific compute jobs.
---

# Use Launch Scientific Compute

Use the current authorized installation on its selected online device. Report
the returned job state and preserve unavailable or unknown values.

- `scientific_compute.get_overview` reads the caller's Launch login identity,
  writable workspaces, caller-accessible idle compute capacity, model readiness,
  and job counts.
- `scientific_compute.list_jobs` lists up to 50 recent jobs owned by the caller.
- `scientific_compute.submit_job` submits one AlphaFold 2 structure prediction
  job (`sequence`, 16–400 standard residues after normalization). Each
  submission requires explicit user approval because Launch sends the sequence
  to its public ColabFold MSA service.
- `scientific_compute.get_job` reads the current status, available artifacts,
  mean confidence score and cleanup state for a `job_id`.
- `scientific_compute.cancel_job` requests cancellation of a `job_id` and
  requires explicit user approval.
- `scientific_compute.download_artifact` reads numerical pLDDT confidence
  scores from `confidence.json` after the artifact is available.

Treat an unavailable device, an unauthorized Launch response and a failed job
as distinct outcomes. Share only the result fields needed for the user's
request. The configured Launch backend origin belongs to the local device
profile.
