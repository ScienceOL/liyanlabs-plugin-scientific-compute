// @vitest-environment jsdom
import { act, createElement, useEffect, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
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
import { nativeLayout } from "./layout";

const native = vi.hoisted(() => ({ width: 390 }));

vi.mock("@liyanlabs/plugin-ui", () => {
  const View = ({
    children,
    onLayout,
    testID,
  }: {
    children?: unknown;
    onLayout?: (event: { nativeEvent: { layout: { width: number } } }) => void;
    testID?: string;
  }) => {
    useEffect(() => {
      onLayout?.({ nativeEvent: { layout: { width: native.width } } });
    }, [onLayout]);
    return createElement("div", { "data-testid": testID }, children as never);
  };
  const colors = {
    surface: "#fff",
    surfaceRaised: "#f0f0f0",
    text: "#111",
    textSecondary: "#555",
    accent: "#0369a1",
    accentForeground: "#fff",
    success: "#16a34a",
    warning: "#d97706",
    error: "#dc2626",
    separator: "#ddd",
  };
  const Pressable = ({
    children,
    onPress,
    disabled,
    accessibilityLabel,
    testID,
  }: Record<string, unknown>) =>
    createElement(
      "button",
      {
        onClick: onPress as () => void,
        disabled: disabled as boolean,
        "aria-label": accessibilityLabel as string,
        "data-testid": testID as string,
      },
      children as never,
    );
  return {
    getLocale: () => "en",
    View,
    ScrollView: View,
    Text: ({
      children,
      accessibilityRole,
    }: {
      children?: unknown;
      accessibilityRole?: string;
    }) =>
      createElement(
        "span",
        accessibilityRole === "alert" ? { role: "alert" } : null,
        children as never,
      ),
    StyleSheet: { create: (value: unknown) => value },
    Pressable,
    useTranslation: () => ({ i18n: { resolvedLanguage: "en" } }),
    useWindowDimensions: () => ({ width: native.width, height: 900 }),
    useThemeColors: () => ({ colors }),
  };
});

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

type Body = ComponentType<CapsuleExtensionProps>;

const overviewFixture = {
  identity: {
    name: "alice",
    role: "user",
    writable_workspaces: ["fold-lab"],
  },
  compute: {
    status: "ready",
    clusters: [
      {
        context: "gpu-cluster-1",
        status: "ready",
        nodes_total: 2,
        nodes_ready: 2,
        nodes_schedulable: 2,
        cpu_total: 64,
        cpu_free: 32,
        memory_total_gb: 256,
        memory_free_gb: 128,
        accelerators: [
          {
            type: "nvidia.com/a100",
            available: 2,
            allocatable: 4,
            capacity: 4,
          },
        ],
      },
    ],
  },
  models: [{ id: "alphafold2", available: true }],
  job_counts: {
    queued: 1,
    running: 0,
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
      status: "queued",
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
      confidence: { mean_plddt: 92.1 },
      created_at_ms: 1734000000000,
    },
  ],
  has_more: false,
};

const confidenceFixture = {
  job_id: "22222222-3333-4444-8555-666666666666",
  artifact_id: "confidence.json",
  confidence: {
    mean_plddt: 92.1,
    per_residue_plddt: [95, 92, 91, 90],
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
    identity: "scientific-compute-native-test",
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
          {
            id: "launch-backup",
            label: "Backup Desktop",
            state: "unavailable_device",
          },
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

describe("Native Scientific Compute Capsule", () => {
  it("adapts layout to measured width", () => {
    expect(nativeLayout(390)).toEqual({ twoColumn: false });
    expect(nativeLayout(640)).toEqual({ twoColumn: true });
    expect(nativeLayout(Number.NaN)).toEqual({ twoColumn: false });
  });

  it("renders compute overview, filters jobs, inspects confidence, and confirms cancellation", async () => {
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
      [...container.querySelectorAll("button")].find(
        (item) =>
          item.getAttribute("aria-label") === label ||
          item.textContent?.includes(label),
      )!;
    try {
      await act(async () => root.render(createElement(runtime.body()!, props)));
      await vi.waitFor(() => {
        expect(container.textContent).toContain("alice");
        expect(container.textContent).toContain("gpu-cluster-1");
        expect(container.textContent).toContain("AlphaFold 2");
      });
      expect(container.textContent).toContain("fold-lab");
      expect(container.textContent).toContain("2 / 4");

      await act(async () => button("Inspect confidence").click());
      await vi.waitFor(() =>
        expect(container.textContent).toContain("90.0–95.0"),
      );

      await act(async () => button("Cancel job").click());
      expect(container.querySelector('[role="alert"]')).toBeNull();

      await act(async () => button("Cancel job").click());
      expect(cancelJob).toHaveBeenCalledTimes(2);

      await act(async () => button("Queued (1)").click());
      expect(
        container.querySelectorAll('[data-testid^="scicomp-job-"]'),
      ).toHaveLength(1);

      await act(async () => button("Backup Desktop").click());
      expect(container.textContent).toContain("This connection is unavailable");
    } finally {
      await act(async () => {
        root.unmount();
        await runtime.owner.dispose();
      });
      container.remove();
    }
    expect(runtime.body()).toBeUndefined();
  });
});
