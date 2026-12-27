import type { ClientModuleToolResult } from "./hostTypes";

export const capabilityKey = "scientific-compute";

export type IdentityRole = "admin" | "user";
export type ComputeStatus =
  | "ready"
  | "partial"
  | "unavailable"
  | "no_workspace";
export type ClusterStatus = "ready" | "unavailable";
export type JobStatus =
  | "queued"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";
export type JobCleanup = "pending" | "complete" | "unknown";
export type JobFilter = "all" | "active" | JobStatus;

export const jobFilters: readonly JobFilter[] = [
  "all",
  "active",
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
];

export interface IdentitySummary {
  name: string;
  role: IdentityRole;
  writable_workspaces: string[];
}

export interface AcceleratorPool {
  type: string;
  available: number | null;
  allocatable: number | null;
  capacity: number | null;
}

export interface ClusterCompute {
  context: string;
  status: ClusterStatus;
  nodes_total: number;
  nodes_ready: number;
  nodes_schedulable: number;
  cpu_total: number | null;
  cpu_free: number | null;
  memory_total_gb: number | null;
  memory_free_gb: number | null;
  accelerators: AcceleratorPool[];
}

export interface ComputeSummary {
  status: ComputeStatus;
  clusters: ClusterCompute[];
}

export interface ModelSummary {
  id: string;
  available: boolean;
}

export interface JobCounts {
  queued: number;
  running: number;
  succeeded: number;
  failed: number;
  cancelled: number;
}

export interface Overview {
  identity: IdentitySummary;
  compute: ComputeSummary;
  models: ModelSummary[];
  job_counts: JobCounts;
}

export interface JobArtifact {
  id: string;
  sha256: string;
  size_bytes: number;
  media_type: string;
}

export interface JobConfidence {
  mean_plddt: number;
}

export interface JobSummary {
  id: string;
  model_id: string;
  status: JobStatus;
  cleanup: JobCleanup;
  result_available: boolean;
  artifacts: JobArtifact[];
  confidence?: JobConfidence | null;
  created_at_ms?: number | null;
}

export interface JobList {
  jobs: JobSummary[];
  has_more: boolean;
}

export interface ConfidenceDetails {
  job_id: string;
  artifact_id: "confidence.json";
  confidence: {
    mean_plddt: number;
    per_residue_plddt: number[];
  };
}

export interface OverviewSnapshot {
  overview: Overview;
  receivedAt: number;
}

export interface JobsSnapshot {
  list: JobList;
  receivedAt: number;
}

export interface AggregateComputeSummary {
  readyClusters: number;
  totalClusters: number;
  gpuAvailable: number | null;
  gpuAllocatable: number | null;
  gpuCapacity: number | null;
  cpuFree: number | null;
  cpuTotal: number | null;
  memoryFreeGb: number | null;
  memoryTotalGb: number | null;
}

export interface ConfidenceBandSummary {
  count: number;
  min: number;
  max: number;
  veryHigh: number;
  confident: number;
  low: number;
  veryLow: number;
}

function recordOf(value: unknown, what: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error(`Invalid scientific compute ${what}`);
  return value as Record<string, unknown>;
}

function nonEmptyText(value: unknown, what: string): string {
  if (typeof value !== "string" || value.trim().length === 0)
    throw new Error(`Invalid scientific compute ${what}`);
  return value;
}

function booleanValue(value: unknown, what: string): boolean {
  if (typeof value !== "boolean")
    throw new Error(`Invalid scientific compute ${what}`);
  return value;
}

function nonNegativeInt(value: unknown, what: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    throw new Error(`Invalid scientific compute ${what}`);
  return value;
}

function nullableNonNegativeInt(value: unknown, what: string): number | null {
  if (value === null) return null;
  return nonNegativeInt(value, what);
}

function nullableNonNegativeFloat(value: unknown, what: string): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
    throw new Error(`Invalid scientific compute ${what}`);
  return value;
}

function plddtScore(value: unknown, what: string): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 100
  )
    throw new Error(`Invalid scientific compute ${what}`);
  return value;
}

function isIdentityRole(value: unknown): value is IdentityRole {
  return value === "admin" || value === "user";
}

function isComputeStatus(value: unknown): value is ComputeStatus {
  return (
    value === "ready" ||
    value === "partial" ||
    value === "unavailable" ||
    value === "no_workspace"
  );
}

function isClusterStatus(value: unknown): value is ClusterStatus {
  return value === "ready" || value === "unavailable";
}

export function isJobStatus(value: unknown): value is JobStatus {
  return (
    value === "queued" ||
    value === "running" ||
    value === "succeeded" ||
    value === "failed" ||
    value === "cancelled"
  );
}

function isJobCleanup(value: unknown): value is JobCleanup {
  return value === "pending" || value === "complete" || value === "unknown";
}

export function isCancelableJob(job: Pick<JobSummary, "status">): boolean {
  return job.status === "queued" || job.status === "running";
}

export function matchesJobFilter(
  job: Pick<JobSummary, "status">,
  filter: JobFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "active") return isCancelableJob(job);
  return job.status === filter;
}

export function hasConfidenceArtifact(
  job: Pick<JobSummary, "result_available" | "artifacts">,
): boolean {
  return (
    job.result_available &&
    job.artifacts.some((artifact) => artifact.id === "confidence.json")
  );
}

export function isConfirmationCancelled(error: unknown): boolean {
  return (
    error instanceof Error && error.name === "ClientModuleConfirmationCancelled"
  );
}

export function toolValue(
  result: ClientModuleToolResult,
): Record<string, unknown> {
  if (result.isError) {
    const message = result.content.find((item) => item.type === "text");
    throw new Error(
      message?.type === "text"
        ? message.text
        : "The scientific compute request failed",
    );
  }
  const content = result.content.find((item) => item.type === "json");
  if (content?.type !== "json")
    throw new Error("The scientific compute result has no structured content");
  return recordOf(content.json, "result");
}

function decodeIdentity(raw: unknown): IdentitySummary {
  const row = recordOf(raw, "identity");
  if (!isIdentityRole(row.role))
    throw new Error("Invalid scientific compute identity role");
  if (!Array.isArray(row.writable_workspaces))
    throw new Error("Invalid scientific compute writable workspaces");
  const workspaces = row.writable_workspaces.map((entry, index) =>
    nonEmptyText(entry, `workspace ${index}`),
  );
  return {
    name: nonEmptyText(row.name, "identity name"),
    role: row.role,
    writable_workspaces: workspaces,
  };
}

function decodeAccelerator(raw: unknown, index: number): AcceleratorPool {
  const row = recordOf(raw, `accelerator ${index}`);
  return {
    type: nonEmptyText(row.type, `accelerator ${index} type`),
    available: nullableNonNegativeInt(
      row.available,
      `accelerator ${index} available`,
    ),
    allocatable: nullableNonNegativeInt(
      row.allocatable,
      `accelerator ${index} allocatable`,
    ),
    capacity: nullableNonNegativeInt(
      row.capacity,
      `accelerator ${index} capacity`,
    ),
  };
}

function decodeCluster(raw: unknown, index: number): ClusterCompute {
  const row = recordOf(raw, `cluster ${index}`);
  if (!isClusterStatus(row.status))
    throw new Error(`Invalid scientific compute cluster ${index} status`);
  const nodesTotal = nonNegativeInt(row.nodes_total, `cluster ${index} nodes`);
  const nodesReady = nonNegativeInt(
    row.nodes_ready,
    `cluster ${index} ready nodes`,
  );
  const nodesSchedulable = nonNegativeInt(
    row.nodes_schedulable,
    `cluster ${index} schedulable nodes`,
  );
  if (nodesReady > nodesTotal || nodesSchedulable > nodesReady)
    throw new Error(`Invalid scientific compute cluster ${index} node counts`);
  if (!Array.isArray(row.accelerators))
    throw new Error(`Invalid scientific compute cluster ${index} accelerators`);
  return {
    context: nonEmptyText(row.context, `cluster ${index} context`),
    status: row.status,
    nodes_total: nodesTotal,
    nodes_ready: nodesReady,
    nodes_schedulable: nodesSchedulable,
    cpu_total: nullableNonNegativeFloat(
      row.cpu_total,
      `cluster ${index} cpu_total`,
    ),
    cpu_free: nullableNonNegativeFloat(
      row.cpu_free,
      `cluster ${index} cpu_free`,
    ),
    memory_total_gb: nullableNonNegativeFloat(
      row.memory_total_gb,
      `cluster ${index} memory_total_gb`,
    ),
    memory_free_gb: nullableNonNegativeFloat(
      row.memory_free_gb,
      `cluster ${index} memory_free_gb`,
    ),
    accelerators: row.accelerators.map(decodeAccelerator),
  };
}

function decodeCompute(raw: unknown): ComputeSummary {
  const row = recordOf(raw, "compute summary");
  if (!isComputeStatus(row.status))
    throw new Error("Invalid scientific compute status");
  if (!Array.isArray(row.clusters))
    throw new Error("Invalid scientific compute clusters");
  const clusters = row.clusters.map(decodeCluster);
  if (row.status === "no_workspace" && clusters.length !== 0)
    throw new Error(
      "Invalid scientific compute clusters for no_workspace status",
    );
  return { status: row.status, clusters };
}

function decodeModel(raw: unknown, index: number): ModelSummary {
  const row = recordOf(raw, `model ${index}`);
  return {
    id: nonEmptyText(row.id, `model ${index} id`),
    available: booleanValue(row.available, `model ${index} availability`),
  };
}

function decodeJobCounts(raw: unknown): JobCounts {
  const row = recordOf(raw, "job counts");
  return {
    queued: nonNegativeInt(row.queued, "queued job count"),
    running: nonNegativeInt(row.running, "running job count"),
    succeeded: nonNegativeInt(row.succeeded, "succeeded job count"),
    failed: nonNegativeInt(row.failed, "failed job count"),
    cancelled: nonNegativeInt(row.cancelled, "cancelled job count"),
  };
}

function decodeArtifact(raw: unknown, index: number): JobArtifact {
  const row = recordOf(raw, `artifact ${index}`);
  return {
    id: nonEmptyText(row.id, `artifact ${index} id`),
    sha256: nonEmptyText(row.sha256, `artifact ${index} sha256`),
    size_bytes: nonNegativeInt(row.size_bytes, `artifact ${index} size`),
    media_type: nonEmptyText(row.media_type, `artifact ${index} media type`),
  };
}

function decodeJobRecord(raw: unknown, what: string): JobSummary {
  const row = recordOf(raw, what);
  if (!isJobStatus(row.status))
    throw new Error(`Invalid scientific compute ${what} status`);
  if (!isJobCleanup(row.cleanup))
    throw new Error(`Invalid scientific compute ${what} cleanup`);
  if (!Array.isArray(row.artifacts))
    throw new Error(`Invalid scientific compute ${what} artifacts`);
  let confidence: JobConfidence | null = null;
  if (row.confidence !== undefined && row.confidence !== null) {
    const scoreRow = recordOf(row.confidence, `${what} confidence`);
    confidence = {
      mean_plddt: plddtScore(scoreRow.mean_plddt, `${what} mean_plddt`),
    };
  }
  const createdAtMs =
    row.created_at_ms === undefined || row.created_at_ms === null
      ? null
      : nonNegativeInt(row.created_at_ms, `${what} created_at_ms`);
  return {
    id: nonEmptyText(row.id, `${what} id`),
    model_id: nonEmptyText(row.model_id, `${what} model_id`),
    status: row.status,
    cleanup: row.cleanup,
    result_available: booleanValue(
      row.result_available,
      `${what} result_available`,
    ),
    artifacts: row.artifacts.map(decodeArtifact),
    confidence,
    created_at_ms: createdAtMs,
  };
}

export function decodeOverview(result: ClientModuleToolResult): Overview {
  const value = toolValue(result);
  if (!Array.isArray(value.models))
    throw new Error("Invalid scientific compute models");
  return {
    identity: decodeIdentity(value.identity),
    compute: decodeCompute(value.compute),
    models: value.models.map(decodeModel),
    job_counts: decodeJobCounts(value.job_counts),
  };
}

export function decodeJobList(result: ClientModuleToolResult): JobList {
  const value = toolValue(result);
  if (!Array.isArray(value.jobs))
    throw new Error("Invalid scientific compute jobs list");
  return {
    jobs: value.jobs.map((entry, index) =>
      decodeJobRecord(entry, `job ${index}`),
    ),
    has_more: booleanValue(value.has_more, "has_more flag"),
  };
}

export function decodeJob(result: ClientModuleToolResult): JobSummary {
  return decodeJobRecord(toolValue(result), "job");
}

export function decodeConfidence(
  result: ClientModuleToolResult,
): ConfidenceDetails {
  const value = toolValue(result);
  if (value.artifact_id !== "confidence.json")
    throw new Error("Invalid scientific compute confidence artifact id");
  const confidenceRow = recordOf(value.confidence, "confidence payload");
  if (
    !Array.isArray(confidenceRow.per_residue_plddt) ||
    confidenceRow.per_residue_plddt.length === 0
  )
    throw new Error("Invalid scientific compute per-residue confidence scores");
  return {
    job_id: nonEmptyText(value.job_id, "confidence job_id"),
    artifact_id: "confidence.json",
    confidence: {
      mean_plddt: plddtScore(confidenceRow.mean_plddt, "confidence mean_plddt"),
      per_residue_plddt: confidenceRow.per_residue_plddt.map((score, index) =>
        plddtScore(score, `residue ${index} plddt`),
      ),
    },
  };
}

function sumComplete(values: ReadonlyArray<number | null>): number | null {
  if (values.length === 0) return null;
  let total = 0;
  for (const value of values) {
    if (value === null) return null;
    total += value;
  }
  return total;
}

export function summarizeCompute(overview: Overview): AggregateComputeSummary {
  const clusters = overview.compute.clusters;
  const readyList = clusters.filter((cluster) => cluster.status === "ready");
  const pools = readyList.flatMap((cluster) => cluster.accelerators);
  return {
    readyClusters: readyList.length,
    totalClusters: clusters.length,
    gpuAvailable: sumComplete(pools.map((pool) => pool.available)),
    gpuAllocatable: sumComplete(pools.map((pool) => pool.allocatable)),
    gpuCapacity: sumComplete(pools.map((pool) => pool.capacity)),
    cpuFree: sumComplete(readyList.map((cluster) => cluster.cpu_free)),
    cpuTotal: sumComplete(readyList.map((cluster) => cluster.cpu_total)),
    memoryFreeGb: sumComplete(
      readyList.map((cluster) => cluster.memory_free_gb),
    ),
    memoryTotalGb: sumComplete(
      readyList.map((cluster) => cluster.memory_total_gb),
    ),
  };
}

export function summarizeConfidence(
  perResidue: readonly number[],
): ConfidenceBandSummary {
  if (perResidue.length === 0) {
    return {
      count: 0,
      min: 0,
      max: 0,
      veryHigh: 0,
      confident: 0,
      low: 0,
      veryLow: 0,
    };
  }
  let min = perResidue[0]!;
  let max = perResidue[0]!;
  let veryHigh = 0;
  let confident = 0;
  let low = 0;
  let veryLow = 0;
  for (const score of perResidue) {
    if (score < min) min = score;
    if (score > max) max = score;
    if (score >= 90) veryHigh++;
    else if (score >= 70) confident++;
    else if (score >= 50) low++;
    else veryLow++;
  }
  return {
    count: perResidue.length,
    min,
    max,
    veryHigh,
    confident,
    low,
    veryLow,
  };
}

export function countJobsByFilter(
  filter: JobFilter,
  counts: JobCounts | undefined,
  jobs: readonly JobSummary[],
): number {
  if (counts) {
    switch (filter) {
      case "all":
        return (
          counts.queued +
          counts.running +
          counts.succeeded +
          counts.failed +
          counts.cancelled
        );
      case "active":
        return counts.queued + counts.running;
      case "queued":
        return counts.queued;
      case "running":
        return counts.running;
      case "succeeded":
        return counts.succeeded;
      case "failed":
        return counts.failed;
      case "cancelled":
        return counts.cancelled;
    }
  }
  return jobs.filter((job) => matchesJobFilter(job, filter)).length;
}
