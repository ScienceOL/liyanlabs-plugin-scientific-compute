import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import {
  ClientModuleConfirmationCancelled,
  PluginLifecycle,
  ResourceRegistry,
} from "./testHarness";
import type {
  ClientModuleConnection,
  ClientModuleContext,
} from "./hostTypes";
import { useScientificCompute, type ScientificComputeModel } from "./hooks";
import { registerScientificComputeResources } from "./resources";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const jobRunning = {
  id: "11111111-2222-4333-8444-555555555555",
  model_id: "alphafold2",
  status: "running",
  cleanup: "pending",
  result_available: false,
  artifacts: [],
  created_at_ms: 1734000001000,
};

const jobSucceeded = {
  id: "22222222-3333-4444-8555-666666666666",
  model_id: "alphafold2",
  status: "succeeded",
  cleanup: "complete",
  result_available: true,
  artifacts: [
    {
      id: "confidence.json",
      sha256: "a".repeat(64),
      size_bytes: 256,
      media_type: "application/json",
    },
  ],
  confidence: { mean_plddt: 91.2 },
  created_at_ms: 1734000000000,
};

const overviewPayload = {
  identity: { name: "alice", role: "user", writable_workspaces: ["ws-1"] },
  compute: {
    status: "ready",
    clusters: [
      {
        context: "cluster-1",
        status: "ready",
        nodes_total: 2,
        nodes_ready: 2,
        nodes_schedulable: 2,
        cpu_total: 64,
        cpu_free: 48,
        memory_total_gb: 256,
        memory_free_gb: 192,
        accelerators: [
          {
            type: "nvidia.com/h100",
            available: 3,
            allocatable: 4,
            capacity: 4,
          },
        ],
      },
    ],
  },
  models: [{ id: "alphafold2", available: true }],
  job_counts: { queued: 0, running: 1, succeeded: 1, failed: 0, cancelled: 0 },
};

const confidencePayload = {
  job_id: jobSucceeded.id,
  artifact_id: "confidence.json",
  confidence: {
    mean_plddt: 91.2,
    per_residue_plddt: [95, 92, 85, 93],
  },
};

function fixture({
  call,
  connections = [
    {
      id: "offline-1",
      label: "Offline Desktop",
      state: "unavailable_device",
    },
    { id: "active-1", label: "Lab Desktop", state: "active" },
  ],
  cancelJob,
}: {
  call: ClientModuleContext<never>["tools"]["call"];
  connections?: ClientModuleConnection[];
  cancelJob?: NonNullable<
    ClientModuleContext<never>["scientificCompute"]
  >["cancelJob"];
}) {
  const owner = new PluginLifecycle();
  const resources = new ResourceRegistry();
  const listConnections = vi.fn(async () => connections);
  const context = {
    signal: owner.signal,
    effect: owner.effect,
    resources: resources.scope(owner),
    connections: { list: listConnections },
    tools: { call },
    scientificCompute: cancelJob ? { cancelJob } : undefined,
  } as unknown as ClientModuleContext<never>;
  registerScientificComputeResources(context);
  let model: ScientificComputeModel | undefined;
  function Harness() {
    model = useScientificCompute(context as never);
    return createElement("div", null, model.connectionId);
  }
  return {
    owner,
    listConnections,
    model: () => model!,
    async mount() {
      const container = document.createElement("div");
      const root = createRoot(container);
      await act(async () => {
        root.render(createElement(Harness));
      });
      return async () => {
        await act(async () => {
          root.unmount();
          await owner.dispose();
        });
      };
    },
  };
}

describe("useScientificCompute hook", () => {
  it("auto-selects the first active connection and loads overview & jobs in parallel", async () => {
    const calls: string[] = [];
    const test = fixture({
      call: async (input) => {
        calls.push(input.toolName);
        return {
          isError: false,
          content: [
            {
              type: "json",
              json:
                input.toolName === "scientific_compute.get_overview"
                  ? overviewPayload
                  : { jobs: [jobRunning, jobSucceeded], has_more: false },
            },
          ],
        };
      },
    });
    const unmount = await test.mount();
    await vi.waitFor(() => {
      expect(test.model().connectionId).toBe("active-1");
      expect(test.model().overview.value?.overview.identity.name).toBe("alice");
      expect(test.model().jobs.value?.list.jobs).toHaveLength(2);
    });
    expect(calls).toContain("scientific_compute.get_overview");
    expect(calls).toContain("scientific_compute.list_jobs");

    await act(async () => test.model().setFilter("active"));
    expect(test.model().filteredJobs.map((job) => job.id)).toEqual([
      jobRunning.id,
    ]);
    await act(async () => test.model().setFilter("succeeded"));
    expect(test.model().filteredJobs.map((job) => job.id)).toEqual([
      jobSucceeded.id,
    ]);

    await act(async () => test.model().selectConnection("offline-1"));
    expect(test.model().connectionId).toBe("offline-1");
    expect(test.model().available).toBe(false);
    expect(test.model().overview.status).toBe("none");
    await unmount();
  });

  it("falls back to the first connection when none are active", async () => {
    const calls: string[] = [];
    const test = fixture({
      connections: [
        {
          id: "offline-a",
          label: "Offline A",
          state: "unavailable_device",
        },
        {
          id: "offline-b",
          label: "Offline B",
          state: "unavailable_device",
        },
      ],
      call: async (input) => {
        calls.push(input.toolName);
        return { isError: false, content: [] };
      },
    });
    const unmount = await test.mount();
    await vi.waitFor(() => expect(test.model().connections.state).toBe("live"));
    expect(test.model().connectionId).toBe("offline-a");
    expect(test.model().available).toBe(false);
    expect(calls).toEqual([]);
    await unmount();
  });

  it("fetches confidence on demand, caches per connection, and clears on switch", async () => {
    const downloads: unknown[] = [];
    const test = fixture({
      connections: [
        { id: "active-1", label: "Desktop 1", state: "active" },
        { id: "active-2", label: "Desktop 2", state: "active" },
      ],
      call: async (input) => {
        if (input.toolName === "scientific_compute.download_artifact") {
          downloads.push({
            connectionId: input.connectionId,
            arguments: input.arguments,
          });
          return {
            isError: false,
            content: [{ type: "json", json: confidencePayload }],
          };
        }
        return {
          isError: false,
          content: [
            {
              type: "json",
              json:
                input.toolName === "scientific_compute.get_overview"
                  ? overviewPayload
                  : { jobs: [jobSucceeded], has_more: false },
            },
          ],
        };
      },
    });
    const unmount = await test.mount();
    await vi.waitFor(() =>
      expect(test.model().jobs.value?.list.jobs).toHaveLength(1),
    );
    await act(async () => {
      await test.model().toggleConfidence(jobSucceeded.id);
    });
    expect(test.model().expandedConfidenceJobs[jobSucceeded.id]).toBe(true);
    expect(test.model().confidenceByJob[jobSucceeded.id]).toEqual({
      status: "ready",
      data: confidencePayload,
    });
    expect(downloads).toHaveLength(1);

    await act(async () => {
      await test.model().toggleConfidence(jobSucceeded.id);
      await test.model().toggleConfidence(jobSucceeded.id);
    });
    expect(downloads).toHaveLength(1);

    await act(async () => test.model().selectConnection("active-2"));
    expect(test.model().confidenceByJob).toEqual({});
    expect(test.model().expandedConfidenceJobs).toEqual({});
    await unmount();
  });

  it("retries failed confidence artifact downloads without collapsing the panel", async () => {
    let attempts = 0;
    const test = fixture({
      call: async (input) => {
        if (input.toolName === "scientific_compute.download_artifact") {
          attempts++;
          if (attempts === 1) {
            return {
              isError: true,
              content: [{ type: "text", text: "Artifact temporarily busy" }],
            };
          }
          return {
            isError: false,
            content: [{ type: "json", json: confidencePayload }],
          };
        }
        return {
          isError: false,
          content: [
            {
              type: "json",
              json:
                input.toolName === "scientific_compute.get_overview"
                  ? overviewPayload
                  : { jobs: [jobSucceeded], has_more: false },
            },
          ],
        };
      },
    });
    const unmount = await test.mount();
    await vi.waitFor(() =>
      expect(test.model().jobs.value?.list.jobs).toHaveLength(1),
    );
    await act(async () => {
      await test.model().toggleConfidence(jobSucceeded.id);
    });
    expect(test.model().expandedConfidenceJobs[jobSucceeded.id]).toBe(true);
    expect(test.model().confidenceByJob[jobSucceeded.id]).toEqual({
      status: "error",
      error: "Artifact temporarily busy",
    });
    await act(async () => {
      await test.model().retryConfidence(jobSucceeded.id);
    });
    expect(test.model().expandedConfidenceJobs[jobSucceeded.id]).toBe(true);
    expect(test.model().confidenceByJob[jobSucceeded.id]).toEqual({
      status: "ready",
      data: confidencePayload,
    });
    await unmount();
  });

  it("handles host-confirmed cancelJob, ignores declined confirmation, and refreshes on success", async () => {
    let overviewReads = 0;
    let jobsReads = 0;
    const cancelMock = vi
      .fn<
        NonNullable<
          ClientModuleContext<never>["scientificCompute"]
        >["cancelJob"]
      >()
      .mockRejectedValueOnce(new ClientModuleConfirmationCancelled())
      .mockResolvedValueOnce({
        isError: false,
        content: [
          {
            type: "json",
            json: { ...jobRunning, status: "cancelled" },
          },
        ],
      })
      .mockRejectedValueOnce(new Error("Launch rejected cancel"));
    const test = fixture({
      cancelJob: cancelMock,
      call: async (input) => {
        if (input.toolName === "scientific_compute.get_overview") {
          overviewReads++;
          return {
            isError: false,
            content: [{ type: "json", json: overviewPayload }],
          };
        }
        jobsReads++;
        return {
          isError: false,
          content: [
            { type: "json", json: { jobs: [jobRunning], has_more: false } },
          ],
        };
      },
    });
    const unmount = await test.mount();
    await vi.waitFor(() => expect(jobsReads).toBe(1));
    await vi.waitFor(() => expect(overviewReads).toBe(1));

    await act(async () => {
      await test.model().cancelJob(jobRunning.id);
    });
    expect(test.model().cancelError).toBeNull();
    expect(test.model().cancellingJobId).toBeNull();
    expect(jobsReads).toBe(1);

    await act(async () => {
      await test.model().cancelJob(jobRunning.id);
    });
    expect(test.model().cancelError).toBeNull();
    await vi.waitFor(() => {
      expect(jobsReads).toBe(2);
      expect(overviewReads).toBe(2);
    });

    await act(async () => {
      await test.model().cancelJob(jobRunning.id);
    });
    expect(test.model().cancelError).toBe("Launch rejected cancel");

    await act(async () => test.model().refresh());
    await vi.waitFor(() => {
      expect(test.listConnections).toHaveBeenCalledTimes(2);
      expect(jobsReads).toBe(3);
      expect(overviewReads).toBe(3);
    });
    await unmount();
  });
});
