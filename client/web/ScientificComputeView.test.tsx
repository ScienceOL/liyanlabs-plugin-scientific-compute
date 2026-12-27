import { act, createElement, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ClientModuleConfirmationCancelled,
  PluginLifecycle,
  ResourceRegistry,
  createPersonalClientModuleAccess,
  personalScopeId,
} from "../shared/testHarness";
import type {
  CapsuleExtensionDefinition,
  CapsuleExtensionProps,
  ClientModuleContext,
} from "../shared/hostTypes";
import { apply } from "./index";
import { labels } from "../shared/translations";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const previousScrollIntoView = HTMLElement.prototype.scrollIntoView;
beforeEach(() =>
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  }),
);
afterEach(() => {
  if (previousScrollIntoView)
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: previousScrollIntoView,
    });
  else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
});

type Body = ComponentType<CapsuleExtensionProps>;

const overviewFixture = {
  identity: {
    name: "dr.chen",
    role: "admin",
    writable_workspaces: ["protein-team", "shared-gpu"],
  },
  compute: {
    status: "ready",
    clusters: [
      {
        context: "launch-gpu-01",
        status: "ready",
        nodes_total: 4,
        nodes_ready: 4,
        nodes_schedulable: 3,
        cpu_total: 128,
        cpu_free: 64,
        memory_total_gb: 512,
        memory_free_gb: null,
        accelerators: [
          {
            type: "nvidia.com/h100",
            available: 4,
            allocatable: 8,
            capacity: 8,
          },
        ],
      },
    ],
  },
  models: [{ id: "alphafold2", available: true }],
  job_counts: {
    queued: 0,
    running: 1,
    succeeded: 1,
    failed: 0,
    cancelled: 0,
  },
};

const jobsFixture = {
  jobs: [
    {
      id: "11111111-2222-4333-8444-555555555555",
      model_id: "alphafold2",
      status: "running",
      cleanup: "pending",
      result_available: false,
      artifacts: [],
      created_at_ms: 1734000001000,
    },
    {
      id: "22222222-3333-4444-8555-666666666666",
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
      ],
      confidence: { mean_plddt: 89.5 },
      created_at_ms: 1734000000000,
    },
  ],
  has_more: true,
};

const confidenceFixture = {
  job_id: "22222222-3333-4444-8555-666666666666",
  artifact_id: "confidence.json",
  confidence: {
    mean_plddt: 89.5,
    per_residue_plddt: [96, 94, 82, 65, 45],
  },
};

const props: CapsuleExtensionProps = {
  address: "liyanlabs-resource://scientific-compute/panel",
  active: true,
  visible: true,
  sessionId: null,
  projectId: null,
};

function fixture(
  call: ClientModuleContext<Body>["tools"]["call"],
  scientificCompute?: ClientModuleContext<Body>["scientificCompute"],
) {
  const owner = new PluginLifecycle();
  const resources = new ResourceRegistry();
  let Body: Body | undefined;
  let view: CapsuleExtensionDefinition | undefined;
  const context: ClientModuleContext<Body> = {
    installationId: "11111111-1111-4111-8111-111111111111",
    identity: "scientific-compute-web-test",
    scopeId: personalScopeId("11111111-1111-4111-8111-111111111111"),
    access: createPersonalClientModuleAccess(),
    environment: {
      backendUrl: "https://liyanlabs.local",
      hubOrigin: "https://hub.liyanlabs.com",
    },
    files: {
      async read() {
        throw new Error("No fixture files");
      },
    },
    signal: owner.signal,
    effect: owner.effect,
    resources: resources.scope(owner),
    connections: {
      async list() {
        return [
          { id: "launch-main", label: "Launch Primary", state: "active" },
        ];
      },
    },
    media: {
      async offer() {
        return { sdp: "" };
      },
    },
    preferences: {
      get: () => undefined,
      set: () => {},
      subscribe: () => () => {},
    },
    users: {
      async lookup() {
        return {};
      },
    },
    tools: { call },
    scientificCompute,
    settings: { register: () => owner.effect(() => () => {}) },
    sidebarRightTabs: {
      register(definition, body) {
        view = definition;
        Body = body;
        return owner.effect(() => () => {
          Body = undefined;
        });
      },
    },
  };
  apply(context, {});
  return { owner, body: () => Body, view };
}

describe("Web Scientific Compute Capsule", () => {
  it("provides trilingual titles and isolation hints", () => {
    expect(labels("zh-CN").title).toBe("先启科学计算平台");
    expect(labels("en-US").title).toBe("Launch Scientific Compute");
    expect(labels("ja-JP").title).toBe("Launch 科学計算プラットフォーム");
  });

  it("renders identity, compute with null-preserving metrics, filterable jobs, confidence, and confirmed cancel", async () => {
    const downloads: unknown[] = [];
    const cancelJob = vi
      .fn<
        NonNullable<ClientModuleContext<Body>["scientificCompute"]>["cancelJob"]
      >()
      .mockRejectedValueOnce(new ClientModuleConfirmationCancelled())
      .mockResolvedValueOnce({
        isError: false,
        content: [
          {
            type: "json",
            json: { ...jobsFixture.jobs[0], status: "cancelled" },
          },
        ],
      });
    const runtime = fixture(
      async (input) => {
        if (input.toolName === "scientific_compute.get_overview") {
          return {
            isError: false,
            content: [{ type: "json", json: overviewFixture }],
          };
        }
        if (input.toolName === "scientific_compute.download_artifact") {
          downloads.push(input.arguments);
          return {
            isError: false,
            content: [{ type: "json", json: confidenceFixture }],
          };
        }
        return {
          isError: false,
          content: [{ type: "json", json: jobsFixture }],
        };
      },
      { cancelJob },
    );
    expect(runtime.view?.workspaceAddress).toBe(props.address);
    expect(runtime.view?.canOpen?.(props.address)).toBe(true);

    const container = document.createElement("div");
    const root = createRoot(container);
    document.body.append(container);
    const button = (label: string) =>
      [...container.querySelectorAll("button")].find((node) =>
        node.textContent?.includes(label),
      )!;
    try {
      await act(async () => root.render(createElement(runtime.body()!, props)));
      await vi.waitFor(() => {
        expect(container.textContent).toContain("dr.chen");
        expect(container.textContent).toContain("launch-gpu-01");
        expect(container.textContent).toContain("AlphaFold 2");
        expect(container.textContent).toContain(
          "11111111-2222-4333-8444-555555555555",
        );
      });
      expect(container.textContent).toContain("protein-team");
      expect(container.textContent).toContain("4 / 8");
      expect(container.textContent).toContain("— / 512 GB");
      expect(container.textContent).toContain(
        "Showing the 50 most recent jobs",
      );

      await act(async () => button("Inspect confidence").click());
      await vi.waitFor(() =>
        expect(container.textContent).toContain("45.0–96.0"),
      );
      expect(downloads).toEqual([
        {
          job_id: "22222222-3333-4444-8555-666666666666",
          artifact_id: "confidence.json",
        },
      ]);
      await act(async () => button("Hide confidence").click());
      expect(container.textContent).not.toContain("45.0–96.0");

      await act(async () => button("Cancel job").click());
      expect(container.querySelector('[role="alert"]')).toBeNull();

      await act(async () => button("Cancel job").click());
      expect(cancelJob).toHaveBeenCalledTimes(2);
      expect(cancelJob).toHaveBeenLastCalledWith(
        {
          connectionId: "launch-main",
          jobId: "11111111-2222-4333-8444-555555555555",
        },
        { signal: expect.any(AbortSignal) },
      );

      await act(async () => button("Succeeded").click());
      expect(container.querySelectorAll("[data-job-id]")).toHaveLength(1);
      expect(
        container.querySelector("[data-job-id]")?.getAttribute("data-job-id"),
      ).toBe("22222222-3333-4444-8555-666666666666");
    } finally {
      await act(async () => {
        root.unmount();
        await runtime.owner.dispose();
      });
      container.remove();
    }
    expect(runtime.body()).toBeUndefined();
  });

  it("displays no_workspace guidance clearly without showing fake zero compute", async () => {
    const runtime = fixture(async (input) => {
      if (input.toolName === "scientific_compute.get_overview") {
        return {
          isError: false,
          content: [
            {
              type: "json",
              json: {
                identity: {
                  name: "bob",
                  role: "user",
                  writable_workspaces: [],
                },
                compute: { status: "no_workspace", clusters: [] },
                models: [{ id: "alphafold2", available: false }],
                job_counts: {
                  queued: 0,
                  running: 0,
                  succeeded: 0,
                  failed: 0,
                  cancelled: 0,
                },
              },
            },
          ],
        };
      }
      return {
        isError: false,
        content: [{ type: "json", json: { jobs: [], has_more: false } }],
      };
    });
    const container = document.createElement("div");
    const root = createRoot(container);
    document.body.append(container);
    try {
      await act(async () => root.render(createElement(runtime.body()!, props)));
      await vi.waitFor(() =>
        expect(container.textContent).toContain("no accessible workspace"),
      );
      expect(container.textContent).toContain("No writable workspace assigned");
      expect(container.textContent).toContain("AlphaFold 2 · Unavailable");
      const kpiValues = [
        ...container.querySelectorAll(".scicomp-kpi-value"),
      ].map((node) => node.textContent);
      expect(kpiValues).toEqual(["0 / 0", "—", "—", "—", "0"]);
    } finally {
      await act(async () => {
        root.unmount();
        await runtime.owner.dispose();
      });
      container.remove();
    }
  });
});
