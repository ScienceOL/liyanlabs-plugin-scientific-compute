import {
  isCancelableJob,
  summarizeCompute,
  type AcceleratorPool,
  type ClusterCompute,
  type ConfidenceBandSummary,
  type JobsSnapshot,
  type OverviewSnapshot,
} from "./contract";
import {
  formatMetricNumber,
  formatRatio,
  type ScientificComputeLabels,
} from "./translations";

export interface KpiCardItem {
  label: string;
  value: string;
}

export interface OverviewPresentation {
  kpiCards: readonly KpiCardItem[];
  lastRefreshedAt: number;
}

export function buildOverviewPresentation(
  copy: ScientificComputeLabels,
  overviewSnapshot: OverviewSnapshot | undefined,
  jobsSnapshot: JobsSnapshot | undefined,
): OverviewPresentation {
  const overview = overviewSnapshot?.overview;
  const aggregate = overview ? summarizeCompute(overview) : null;
  const activeJobsCount = overview
    ? overview.job_counts.queued + overview.job_counts.running
    : jobsSnapshot
      ? jobsSnapshot.list.jobs.filter(isCancelableJob).length
      : null;
  const gpuValue =
    aggregate &&
    (aggregate.gpuAvailable !== null || aggregate.gpuCapacity !== null)
      ? `${formatMetricNumber(aggregate.gpuAvailable, 0)} / ${formatMetricNumber(aggregate.gpuCapacity, 0)}`
      : copy.metricUnavailable;
  return {
    lastRefreshedAt: Math.max(
      overviewSnapshot?.receivedAt ?? 0,
      jobsSnapshot?.receivedAt ?? 0,
    ),
    kpiCards: [
      {
        label: copy.kpiClusters,
        value: aggregate
          ? `${aggregate.readyClusters} / ${aggregate.totalClusters}`
          : copy.metricUnavailable,
      },
      {
        label: copy.kpiIdleGpus,
        value: gpuValue,
      },
      {
        label: copy.kpiFreeCpu,
        value: aggregate
          ? formatRatio(aggregate.cpuFree, aggregate.cpuTotal, copy.unitCores)
          : copy.metricUnavailable,
      },
      {
        label: copy.kpiFreeMemory,
        value: aggregate
          ? formatRatio(
              aggregate.memoryFreeGb,
              aggregate.memoryTotalGb,
              copy.unitGb,
            )
          : copy.metricUnavailable,
      },
      {
        label: copy.kpiActiveJobs,
        value:
          activeJobsCount !== null
            ? String(activeJobsCount)
            : copy.metricUnavailable,
      },
    ],
  };
}

export function formatClusterNodes(
  cluster: ClusterCompute,
  copy: ScientificComputeLabels,
): string {
  return `${cluster.nodes_ready} ${copy.nodesReady} · ${cluster.nodes_schedulable} ${copy.nodesSchedulable} · ${cluster.nodes_total} ${copy.nodesTotal}`;
}

export function acceleratorPresentation(
  pool: AcceleratorPool,
  copy: ScientificComputeLabels,
): { breakdown: string; barPercent: number | null } {
  const barPercent =
    pool.available !== null && pool.capacity !== null && pool.capacity > 0
      ? Math.round(
          Math.min(100, Math.max(0, (pool.available / pool.capacity) * 100)) *
            10,
        ) / 10
      : null;
  return {
    barPercent,
    breakdown: `${formatMetricNumber(pool.available, 0)} ${copy.acceleratorAvailable} · ${formatMetricNumber(pool.allocatable, 0)} ${copy.acceleratorAllocatable} · ${formatMetricNumber(pool.capacity, 0)} ${copy.acceleratorCapacity}`,
  };
}

export interface ConfidenceBandItem {
  key: "very-high" | "confident" | "low" | "very-low";
  label: string;
  count: number;
  percent: number;
  color: string;
}

export function confidenceBands(
  summary: ConfidenceBandSummary,
  copy: ScientificComputeLabels,
): readonly ConfidenceBandItem[] {
  const percent = (count: number) =>
    summary.count > 0 ? Math.round((count / summary.count) * 1000) / 10 : 0;
  return [
    {
      key: "very-high",
      label: copy.bandVeryHigh,
      count: summary.veryHigh,
      percent: percent(summary.veryHigh),
      color: "#0053d6",
    },
    {
      key: "confident",
      label: copy.bandConfident,
      count: summary.confident,
      percent: percent(summary.confident),
      color: "#38bdf8",
    },
    {
      key: "low",
      label: copy.bandLow,
      count: summary.low,
      percent: percent(summary.low),
      color: "#eab308",
    },
    {
      key: "very-low",
      label: copy.bandVeryLow,
      count: summary.veryLow,
      percent: percent(summary.veryLow),
      color: "#f97316",
    },
  ];
}
