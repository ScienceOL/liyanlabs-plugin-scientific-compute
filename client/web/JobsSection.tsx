import { Button } from "@liyanlabs/plugin-ui";
import {
  countJobsByFilter,
  hasConfidenceArtifact,
  isCancelableJob,
  jobFilters,
  summarizeConfidence,
  type JobCounts,
  type JobStatus,
  type JobSummary,
} from "../shared/contract";
import type {
  ConfidenceLoadState,
  ScientificComputeModel,
} from "../shared/hooks";
import { confidenceBands } from "../shared/presentation";
import {
  cleanupStatusLabel,
  formatTimestamp,
  jobFilterLabel,
  jobStatusLabel,
  modelDisplayName,
  type ScientificComputeLabels,
} from "../shared/translations";

function jobStatusTone(
  status: JobStatus,
): "ok" | "busy" | "warn" | "fault" | "neutral" {
  switch (status) {
    case "succeeded":
      return "ok";
    case "running":
      return "busy";
    case "queued":
      return "warn";
    case "failed":
      return "fault";
    case "cancelled":
      return "neutral";
  }
}

function ConfidencePanel({
  entry,
  copy,
  onRetry,
}: {
  entry: ConfidenceLoadState | undefined;
  copy: ScientificComputeLabels;
  onRetry: () => void;
}) {
  if (!entry || entry.status === "loading") {
    return (
      <div className="scicomp-confidence-box">
        <p className="scicomp-note">{copy.loadingConfidence}</p>
      </div>
    );
  }
  if (entry.status === "error" || !entry.data) {
    return (
      <div className="scicomp-confidence-box">
        <p role="alert" className="scicomp-error">
          {entry.error ?? copy.confidenceFailed}
        </p>
        <div>
          <Button type="button" size="xs" variant="outline" onClick={onRetry}>
            {copy.retry}
          </Button>
        </div>
      </div>
    );
  }
  const { mean_plddt: meanPlddt, per_residue_plddt: perResidue } =
    entry.data.confidence;
  const summary = summarizeConfidence(perResidue);
  const bands = confidenceBands(summary, copy);
  return (
    <div className="scicomp-confidence-box">
      <div className="scicomp-confidence-stats">
        <span>
          {copy.meanPlddtLabel}:{" "}
          <strong className="scicomp-num">{meanPlddt.toFixed(1)}</strong>
        </span>
        <span>
          {copy.confidenceRange}:{" "}
          <strong className="scicomp-num">
            {summary.min.toFixed(1)}–{summary.max.toFixed(1)}
          </strong>
        </span>
        <span>
          {copy.confidenceResidues}:{" "}
          <strong className="scicomp-num">{summary.count}</strong>
        </span>
      </div>
      <div className="scicomp-band-bar" aria-hidden="true">
        {bands.map((band) =>
          band.count > 0 ? (
            <div
              key={band.key}
              className={`scicomp-band-seg scicomp-band-${band.key}`}
              style={{ width: `${band.percent}%` }}
            />
          ) : null,
        )}
      </div>
      <div className="scicomp-band-legend">
        {bands.map((band) => (
          <span key={band.key}>
            <span className={`scicomp-band-dot scicomp-band-${band.key}`} />
            {band.label}: {band.count}
          </span>
        ))}
      </div>
    </div>
  );
}

function JobCard({
  job,
  model,
  copy,
}: {
  job: JobSummary;
  model: ScientificComputeModel;
  copy: ScientificComputeLabels;
}) {
  const confidenceAvailable = hasConfidenceArtifact(job);
  const confidenceExpanded = Boolean(model.expandedConfidenceJobs[job.id]);
  const confidenceEntry = model.confidenceByJob[job.id];
  const cancelable = isCancelableJob(job) && model.canCancel;
  const cancellingThis = model.cancellingJobId === job.id;

  return (
    <article className="scicomp-card" data-job-id={job.id}>
      <div className="scicomp-job-top">
        <div className="scicomp-job-badges">
          <span className="scicomp-chip" data-tone={jobStatusTone(job.status)}>
            {jobStatusLabel(copy, job.status)}
          </span>
          <span className="scicomp-chip" data-tone="neutral">
            {modelDisplayName(job.model_id)}
          </span>
          {job.confidence ? (
            <span className="scicomp-chip" data-tone="ok">
              {copy.meanPlddtLabel} · {job.confidence.mean_plddt.toFixed(1)}
            </span>
          ) : null}
        </div>
        <span className="scicomp-mono scicomp-job-id">{job.id}</span>
      </div>
      <div className="scicomp-job-meta">
        <span>
          {copy.createdAtLabel}: {formatTimestamp(job.created_at_ms)}
        </span>
        <span>
          {copy.cleanupLabel}: {cleanupStatusLabel(copy, job.cleanup)}
        </span>
        {job.artifacts.length > 0 ? (
          <span>
            {copy.artifactsLabel}:{" "}
            {job.artifacts.map((artifact) => artifact.id).join(", ")}
          </span>
        ) : null}
      </div>
      {confidenceAvailable || cancelable ? (
        <div className="scicomp-job-actions">
          {confidenceAvailable ? (
            <Button
              type="button"
              size="xs"
              variant="outline"
              aria-expanded={confidenceExpanded}
              onClick={() => void model.toggleConfidence(job.id)}
            >
              {confidenceExpanded
                ? copy.hideConfidence
                : copy.inspectConfidence}
            </Button>
          ) : null}
          {cancelable ? (
            <Button
              type="button"
              size="xs"
              variant="destructive"
              disabled={model.cancellingJobId !== null}
              onClick={() => void model.cancelJob(job.id)}
            >
              {cancellingThis ? copy.cancellingJob : copy.cancelJob}
            </Button>
          ) : null}
        </div>
      ) : null}
      {confidenceExpanded ? (
        <ConfidencePanel
          entry={confidenceEntry}
          copy={copy}
          onRetry={() => void model.retryConfidence(job.id)}
        />
      ) : null}
    </article>
  );
}

export function JobsSection({
  model,
  jobCounts,
  copy,
}: {
  model: ScientificComputeModel;
  jobCounts: JobCounts | undefined;
  copy: ScientificComputeLabels;
}) {
  const allJobs = model.jobs.value?.list.jobs ?? [];
  const hasMore = model.jobs.value?.list.has_more ?? false;
  return (
    <section className="scicomp-section" aria-label={copy.jobsSection}>
      <div className="scicomp-section-head">
        <h3>{copy.jobsSection}</h3>
      </div>
      <div
        className="scicomp-filter-bar"
        role="group"
        aria-label={copy.jobsSection}
      >
        {jobFilters.map((item) => {
          const count = countJobsByFilter(item, jobCounts, allJobs);
          return (
            <button
              key={item}
              type="button"
              className="scicomp-filter-pill"
              aria-pressed={model.filter === item}
              onClick={() => model.setFilter(item)}
            >
              <span>{jobFilterLabel(copy, item)}</span>
              <span className="scicomp-filter-count">{count}</span>
            </button>
          );
        })}
      </div>
      {model.cancelError ? (
        <p role="alert" className="scicomp-error">
          {copy.cancelFailed} {model.cancelError}
        </p>
      ) : null}
      {model.jobs.status === "failed" ? (
        <p role="alert" className="scicomp-error">
          {model.jobs.failure instanceof Error
            ? model.jobs.failure.message
            : copy.jobsFailed}
        </p>
      ) : null}
      {model.jobs.status === "loading" && !model.jobs.value ? (
        <div className="scicomp-empty">
          <p className="scicomp-muted">{copy.loadingJobs}</p>
        </div>
      ) : allJobs.length === 0 ? (
        <div className="scicomp-empty">
          <p className="scicomp-muted">{copy.noJobs}</p>
        </div>
      ) : model.filteredJobs.length === 0 ? (
        <div className="scicomp-empty">
          <p className="scicomp-muted">{copy.noFilteredJobs}</p>
        </div>
      ) : (
        <div className="scicomp-jobs-list">
          {model.filteredJobs.map((job) => (
            <JobCard key={job.id} job={job} model={model} copy={copy} />
          ))}
        </div>
      )}
      {hasMore ? <p className="scicomp-note">{copy.hasMoreJobs}</p> : null}
    </section>
  );
}
