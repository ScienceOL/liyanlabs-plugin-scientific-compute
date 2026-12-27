import { describe, expect, it } from "vitest";
import { ClientModuleConfirmationCancelled } from "./testHarness";
import {
  countJobsByFilter,
  decodeConfidence,
  decodeJob,
  decodeJobList,
  decodeOverview,
  hasConfidenceArtifact,
  isCancelableJob,
  isConfirmationCancelled,
  summarizeCompute,
  summarizeConfidence,
} from "./contract";

const json = (value: Record<string, unknown>) => ({
  isError: false,
  content: [{ type: "json" as const, json: value }],
});

const failure = (text: string) => ({
  isError: true,
  content: [{ type: "text" as const, text }],
});

const sampleOverview = {
  identity: {
    name: "alice",
    role: "admin",
    writable_workspaces: ["bio-lab", "fold-prod"],
  },
  compute: {
    status: "partial",
    clusters: [
      {
        context: "gpu-east",
        status: "ready",
        nodes_total: 4,
        nodes_ready: 4,
        nodes_schedulable: 3,
        cpu_total: 128,
        cpu_free: 64.5,
        memory_total_gb: 512,
        memory_free_gb: 256.25,
        accelerators: [
          {
            type: "nvidia.com/h100",
            available: 4,
            allocatable: 8,
            capacity: 8,
          },
          {
            type: "nvidia.com/a100",
            available: 2,
            allocatable: 4,
            capacity: 4,
          },
        ],
      },
      {
        context: "gpu-west",
        status: "unavailable",
        nodes_total: 2,
        nodes_ready: 0,
        nodes_schedulable: 0,
        cpu_total: null,
        cpu_free: null,
        memory_total_gb: null,
        memory_free_gb: null,
        accelerators: [
          {
            type: "nvidia.com/h100",
            available: null,
            allocatable: null,
            capacity: null,
          },
        ],
      },
    ],
  },
  models: [{ id: "alphafold2", available: true }],
  job_counts: {
    queued: 1,
    running: 2,
    succeeded: 5,
    failed: 1,
    cancelled: 0,
  },
};

const sampleJob = {
  id: "11111111-2222-4333-8444-555555555555",
  model_id: "alphafold2",
  status: "succeeded",
  cleanup: "complete",
  result_available: true,
  artifacts: [
    {
      id: "confidence.json",
      sha256: "a".repeat(64),
      size_bytes: 512,
      media_type: "application/json",
    },
    {
      id: "structure.pdb",
      sha256: "b".repeat(64),
      size_bytes: 4096,
      media_type: "chemical/x-pdb",
    },
  ],
  confidence: { mean_plddt: 88.4 },
  created_at_ms: 1734000000000,
};

describe("Scientific Compute contract decoding", () => {
  it("decodes overview while strictly preserving null metrics", () => {
    const overview = decodeOverview(json(sampleOverview));
    expect(overview.identity).toEqual(sampleOverview.identity);
    expect(overview.compute.clusters[1]).toMatchObject({
      context: "gpu-west",
      status: "unavailable",
      cpu_total: null,
      cpu_free: null,
      memory_total_gb: null,
      memory_free_gb: null,
      accelerators: [
        {
          type: "nvidia.com/h100",
          available: null,
          allocatable: null,
          capacity: null,
        },
      ],
    });
    expect(overview.models).toEqual([{ id: "alphafold2", available: true }]);
    expect(overview.job_counts.running).toBe(2);
  });

  it.each([
    [
      "unknown role",
      {
        ...sampleOverview,
        identity: { ...sampleOverview.identity, role: "owner" },
      },
    ],
    [
      "clusters present when status is no_workspace",
      {
        ...sampleOverview,
        compute: { ...sampleOverview.compute, status: "no_workspace" },
      },
    ],
    [
      "nodes_ready exceeding nodes_total",
      {
        ...sampleOverview,
        compute: {
          status: "ready",
          clusters: [
            {
              ...sampleOverview.compute.clusters[0],
              nodes_total: 2,
              nodes_ready: 3,
            },
          ],
        },
      },
    ],
    [
      "undefined nullable metric instead of null",
      {
        ...sampleOverview,
        compute: {
          status: "ready",
          clusters: [
            { ...sampleOverview.compute.clusters[0], cpu_free: undefined },
          ],
        },
      },
    ],
    [
      "negative job count",
      {
        ...sampleOverview,
        job_counts: { ...sampleOverview.job_counts, queued: -1 },
      },
    ],
  ])("rejects invalid overview with %s", (_label, payload) => {
    expect(() => decodeOverview(json(payload))).toThrow(
      /Invalid scientific compute/,
    );
  });

  it("surfaces tool errors and rejects missing structured JSON", () => {
    expect(() =>
      decodeOverview(failure("Launch did not authorize this operation.")),
    ).toThrow("Launch did not authorize this operation.");
    expect(() => decodeJobList({ isError: false, content: [] })).toThrow(
      "no structured content",
    );
  });

  it("decodes job list and individual jobs including omitted optional fields", () => {
    const minimalJob = {
      id: "22222222-3333-4444-8555-666666666666",
      model_id: "alphafold2",
      status: "queued",
      cleanup: "pending",
      result_available: false,
      artifacts: [],
    };
    const list = decodeJobList(
      json({ jobs: [sampleJob, minimalJob], has_more: true }),
    );
    expect(list.has_more).toBe(true);
    expect(list.jobs).toHaveLength(2);
    expect(list.jobs[0]?.confidence).toEqual({ mean_plddt: 88.4 });
    expect(list.jobs[1]?.confidence).toBeNull();
    expect(list.jobs[1]?.created_at_ms).toBeNull();
    expect(decodeJob(json(minimalJob)).status).toBe("queued");
  });

  it("decodes confidence.json artifact and rejects invalid confidence payloads", () => {
    const decoded = decodeConfidence(
      json({
        job_id: sampleJob.id,
        artifact_id: "confidence.json",
        confidence: {
          mean_plddt: 75,
          per_residue_plddt: [95, 80, 60, 40, 100],
        },
      }),
    );
    expect(decoded.confidence.per_residue_plddt).toEqual([95, 80, 60, 40, 100]);
    expect(() =>
      decodeConfidence(
        json({
          job_id: sampleJob.id,
          artifact_id: "structure.pdb",
          confidence: { mean_plddt: 75, per_residue_plddt: [75] },
        }),
      ),
    ).toThrow(/artifact id/);
    expect(() =>
      decodeConfidence(
        json({
          job_id: sampleJob.id,
          artifact_id: "confidence.json",
          confidence: { mean_plddt: 101, per_residue_plddt: [90] },
        }),
      ),
    ).toThrow(/mean_plddt/);
    expect(() =>
      decodeConfidence(
        json({
          job_id: sampleJob.id,
          artifact_id: "confidence.json",
          confidence: { mean_plddt: 70, per_residue_plddt: [] },
        }),
      ),
    ).toThrow(/per-residue/);
  });

  it("summarizes compute aggregates without coercing missing metrics to zero", () => {
    const partial = decodeOverview(json(sampleOverview));
    expect(summarizeCompute(partial)).toEqual({
      readyClusters: 1,
      totalClusters: 2,
      gpuAvailable: 6,
      gpuAllocatable: 12,
      gpuCapacity: 12,
      cpuFree: 64.5,
      cpuTotal: 128,
      memoryFreeGb: 256.25,
      memoryTotalGb: 512,
    });

    const missingCpuAndGpu = decodeOverview(
      json({
        ...sampleOverview,
        compute: {
          status: "ready",
          clusters: [
            {
              ...sampleOverview.compute.clusters[0],
              cpu_free: null,
              accelerators: [
                {
                  type: "nvidia.com/h100",
                  available: null,
                  allocatable: 8,
                  capacity: 8,
                },
              ],
            },
          ],
        },
      }),
    );
    expect(summarizeCompute(missingCpuAndGpu)).toEqual({
      readyClusters: 1,
      totalClusters: 1,
      gpuAvailable: null,
      gpuAllocatable: 8,
      gpuCapacity: 8,
      cpuFree: null,
      cpuTotal: 128,
      memoryFreeGb: 256.25,
      memoryTotalGb: 512,
    });

    const noWorkspace = decodeOverview(
      json({
        ...sampleOverview,
        compute: { status: "no_workspace", clusters: [] },
      }),
    );
    expect(summarizeCompute(noWorkspace)).toEqual({
      readyClusters: 0,
      totalClusters: 0,
      gpuAvailable: null,
      gpuAllocatable: null,
      gpuCapacity: null,
      cpuFree: null,
      cpuTotal: null,
      memoryFreeGb: null,
      memoryTotalGb: null,
    });
  });

  it("classifies pLDDT confidence bands on exact boundaries", () => {
    expect(summarizeConfidence([100, 90, 89.9, 70, 69.9, 50, 49.9, 0])).toEqual(
      {
        count: 8,
        min: 0,
        max: 100,
        veryHigh: 2,
        confident: 2,
        low: 2,
        veryLow: 2,
      },
    );
    expect(summarizeConfidence([])).toEqual({
      count: 0,
      min: 0,
      max: 0,
      veryHigh: 0,
      confident: 0,
      low: 0,
      veryLow: 0,
    });
  });

  it("evaluates job predicates, filter counts, and confirmation cancellation", () => {
    const decoded = decodeJob(json(sampleJob));
    expect(isCancelableJob(decoded)).toBe(false);
    expect(isCancelableJob({ status: "queued" })).toBe(true);
    expect(isCancelableJob({ status: "running" })).toBe(true);
    expect(hasConfidenceArtifact(decoded)).toBe(true);
    expect(
      hasConfidenceArtifact({
        result_available: false,
        artifacts: decoded.artifacts,
      }),
    ).toBe(false);
    expect(
      isConfirmationCancelled(new ClientModuleConfirmationCancelled()),
    ).toBe(true);
    expect(isConfirmationCancelled(new Error("other"))).toBe(false);
    expect(countJobsByFilter("all", sampleOverview.job_counts, [])).toBe(9);
    expect(countJobsByFilter("active", sampleOverview.job_counts, [])).toBe(3);
    expect(countJobsByFilter("succeeded", undefined, [decoded])).toBe(1);
  });
});
