import type {
  AcceleratorPool,
  ClusterCompute,
  ComputeStatus,
  Overview,
} from "../shared/contract";
import {
  acceleratorPresentation,
  formatClusterNodes,
} from "../shared/presentation";
import {
  clusterStatusLabel,
  computeStatusLabel,
  formatRatio,
  modelDisplayName,
  type ScientificComputeLabels,
} from "../shared/translations";

function computeStatusTone(
  status: ComputeStatus,
): "ok" | "warn" | "fault" | "neutral" {
  switch (status) {
    case "ready":
      return "ok";
    case "partial":
      return "warn";
    case "unavailable":
      return "fault";
    case "no_workspace":
      return "neutral";
  }
}

function AcceleratorRow({
  pool,
  copy,
}: {
  pool: AcceleratorPool;
  copy: ScientificComputeLabels;
}) {
  const { breakdown, barPercent } = acceleratorPresentation(pool, copy);
  return (
    <div className="scicomp-accel-item">
      <div className="scicomp-accel-top">
        <span className="scicomp-mono">{pool.type}</span>
        <span className="scicomp-num scicomp-muted">{breakdown}</span>
      </div>
      {barPercent !== null ? (
        <div className="scicomp-bar-track" aria-hidden="true">
          <div
            className="scicomp-bar-fill"
            style={{ width: `${barPercent}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

function ClusterCard({
  cluster,
  copy,
}: {
  cluster: ClusterCompute;
  copy: ScientificComputeLabels;
}) {
  return (
    <article className="scicomp-card">
      <div className="scicomp-cluster-head">
        <h4 className="scicomp-mono">{cluster.context}</h4>
        <span
          className="scicomp-chip"
          data-tone={cluster.status === "ready" ? "ok" : "fault"}
        >
          {clusterStatusLabel(copy, cluster.status)}
        </span>
      </div>
      <dl className="scicomp-metrics-row">
        <div className="scicomp-metric-cell">
          <dt>{copy.nodesLabel}</dt>
          <dd>{formatClusterNodes(cluster, copy)}</dd>
        </div>
        <div className="scicomp-metric-cell">
          <dt>{copy.cpuLabel}</dt>
          <dd>
            {formatRatio(cluster.cpu_free, cluster.cpu_total, copy.unitCores)}
          </dd>
        </div>
        <div className="scicomp-metric-cell">
          <dt>{copy.memoryLabel}</dt>
          <dd>
            {formatRatio(
              cluster.memory_free_gb,
              cluster.memory_total_gb,
              copy.unitGb,
            )}
          </dd>
        </div>
      </dl>
      <div className="scicomp-accel-list">
        <span className="scicomp-note">{copy.acceleratorsLabel}</span>
        {cluster.accelerators.length > 0 ? (
          cluster.accelerators.map((pool) => (
            <AcceleratorRow key={pool.type} pool={pool} copy={copy} />
          ))
        ) : (
          <p className="scicomp-note">{copy.noAccelerators}</p>
        )}
      </div>
    </article>
  );
}

export function ComputeSection({
  overview,
  copy,
}: {
  overview: Overview;
  copy: ScientificComputeLabels;
}) {
  const { compute, models } = overview;
  return (
    <section className="scicomp-section" aria-label={copy.computeSection}>
      <div className="scicomp-section-head">
        <h3>{copy.computeSection}</h3>
        <span
          className="scicomp-chip"
          data-tone={computeStatusTone(compute.status)}
        >
          {computeStatusLabel(copy, compute.status)}
        </span>
      </div>
      {compute.status === "no_workspace" ? (
        <div className="scicomp-empty">
          <p className="scicomp-muted">{copy.computeNoWorkspaceHint}</p>
        </div>
      ) : compute.clusters.length === 0 ? (
        <div className="scicomp-empty">
          <p className="scicomp-muted">{copy.computeUnavailableHint}</p>
        </div>
      ) : (
        <>
          {compute.status === "unavailable" ? (
            <p role="alert" className="scicomp-error">
              {copy.computeUnavailableHint}
            </p>
          ) : null}
          <div className="scicomp-cluster-grid">
            {compute.clusters.map((cluster) => (
              <ClusterCard
                key={cluster.context}
                cluster={cluster}
                copy={copy}
              />
            ))}
          </div>
        </>
      )}
      <article className="scicomp-card" aria-label={copy.modelsSection}>
        <h4>{copy.modelsSection}</h4>
        {models.length > 0 ? (
          <div className="scicomp-models-row">
            {models.map((model) => (
              <span
                key={model.id}
                className="scicomp-chip"
                data-tone={model.available ? "ok" : "fault"}
              >
                {modelDisplayName(model.id)} ·{" "}
                {model.available ? copy.modelAvailable : copy.modelUnavailable}
              </span>
            ))}
          </div>
        ) : (
          <p className="scicomp-note">{copy.noModels}</p>
        )}
      </article>
    </section>
  );
}
