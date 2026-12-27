import { describe, expect, it, vi } from "vitest";
import { PluginLifecycle, ResourceRegistry } from "./testHarness";
import {
  jobsAddress,
  overviewAddress,
  pollIntervalMs,
  registerScientificComputeResources,
  type ScientificComputeResourceContext,
} from "./resources";

const overviewPayload = {
  identity: { name: "alice", role: "user", writable_workspaces: ["lab-a"] },
  compute: {
    status: "ready",
    clusters: [
      {
        context: "gpu-a",
        status: "ready",
        nodes_total: 2,
        nodes_ready: 2,
        nodes_schedulable: 2,
        cpu_total: 64,
        cpu_free: 32,
        memory_total_gb: 256,
        memory_free_gb: 128,
        accelerators: [
          { type: "nvidia.com/gpu", available: 2, allocatable: 4, capacity: 4 },
        ],
      },
    ],
  },
  models: [{ id: "alphafold2", available: true }],
  job_counts: { queued: 0, running: 1, succeeded: 2, failed: 0, cancelled: 0 },
};

const jobsPayload = {
  jobs: [
    {
      id: "11111111-2222-4333-8444-555555555555",
      model_id: "alphafold2",
      status: "running",
      cleanup: "pending",
      result_available: false,
      artifacts: [],
      created_at_ms: 1734000000000,
    },
  ],
  has_more: false,
};

function fixture(call: ScientificComputeResourceContext["tools"]["call"]) {
  const owner = new PluginLifecycle();
  const registry = new ResourceRegistry();
  const ctx = {
    signal: owner.signal,
    effect: owner.effect,
    resources: registry.scope(owner),
    tools: { call },
  } as unknown as ScientificComputeResourceContext;
  registerScientificComputeResources(ctx);
  return { owner, ctx };
}

describe("Scientific Compute resources", () => {
  it("loads overview and jobs independently and in parallel", async () => {
    const calls: Array<{
      capabilityKey: string;
      connectionId?: string;
      toolName: string;
      arguments: Record<string, unknown>;
    }> = [];
    const { owner, ctx } = fixture(async (input) => {
      calls.push(input);
      return {
        isError: false,
        content: [
          {
            type: "json",
            json:
              input.toolName === "scientific_compute.get_overview"
                ? overviewPayload
                : jobsPayload,
          },
        ],
      };
    });
    const overviewAddr = overviewAddress("desktop-1", 0);
    const jobsAddr = jobsAddress("desktop-1", 0);
    const holder = new AbortController();
    const overviewSource = ctx.resources.source(overviewAddr);
    const jobsSource = ctx.resources.source(jobsAddr);
    ctx.resources.pin(overviewAddr, holder.signal);
    ctx.resources.pin(jobsAddr, holder.signal);

    await vi.waitFor(() => {
      expect(overviewSource.getSnapshot().status).toBe("live");
      expect(jobsSource.getSnapshot().status).toBe("live");
    });
    expect(calls).toEqual([
      {
        capabilityKey: "scientific-compute",
        connectionId: "desktop-1",
        toolName: "scientific_compute.get_overview",
        arguments: {},
      },
      {
        capabilityKey: "scientific-compute",
        connectionId: "desktop-1",
        toolName: "scientific_compute.list_jobs",
        arguments: {},
      },
    ]);
    holder.abort();
    await owner.dispose();
  });

  it("polls every 15 seconds and recovers after a failed poll", async () => {
    vi.useFakeTimers();
    try {
      let attempts = 0;
      const { owner, ctx } = fixture(async () => {
        attempts++;
        if (attempts === 2) throw new Error("Launch is unavailable");
        return {
          isError: false,
          content: [{ type: "json", json: overviewPayload }],
        };
      });
      const address = overviewAddress("desktop-1", 0);
      const holder = new AbortController();
      const source = ctx.resources.source(address);
      ctx.resources.pin(address, holder.signal);
      await vi.advanceTimersByTimeAsync(0);
      expect(source.getSnapshot().status).toBe("live");
      await vi.advanceTimersByTimeAsync(pollIntervalMs);
      expect(source.getSnapshot().status).toBe("failed");
      expect((source.getSnapshot().failure as Error).message).toBe(
        "Launch is unavailable",
      );
      await vi.advanceTimersByTimeAsync(pollIntervalMs);
      expect(source.getSnapshot().status).toBe("live");
      expect(attempts).toBe(3);
      holder.abort();
      await owner.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects missing connections and unknown resource paths", async () => {
    const { owner, ctx } = fixture(async () => ({
      isError: false,
      content: [],
    }));
    for (const [address, message] of [
      [
        "liyanlabs-resource://scientific-compute/overview",
        "Select a connected Launch Scientific Compute device",
      ],
      [
        overviewAddress("desktop-1").replace("/overview", "/unknown"),
        "Unknown scientific compute resource",
      ],
    ] as const) {
      const holder = new AbortController();
      const source = ctx.resources.source(address);
      ctx.resources.pin(address, holder.signal);
      await vi.waitFor(() =>
        expect(source.getSnapshot().status).toBe("failed"),
      );
      expect((source.getSnapshot().failure as Error).message).toBe(message);
      holder.abort();
    }
    expect(
      ctx.resources
        .source("liyanlabs-resource://sc9300/telemetry?connection=x")
        .getSnapshot().status,
    ).toBe("none");
    await owner.dispose();
  });

  it("aborts in-flight calls on module dispose", async () => {
    let aborted = false;
    const { owner, ctx } = fixture(
      (_input, options) =>
        new Promise((_resolve, reject) => {
          options!.signal!.addEventListener(
            "abort",
            () => {
              aborted = true;
              reject(new Error("aborted"));
            },
            { once: true },
          );
        }),
    );
    const address = jobsAddress("desktop-1");
    const holder = new AbortController();
    ctx.resources.pin(address, holder.signal);
    await Promise.resolve();
    await owner.dispose();
    expect(aborted).toBe(true);
    expect(ctx.resources.source(address).getSnapshot().status).toBe("none");
  });
});
