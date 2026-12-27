import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type {
  ClientModuleConnection,
  ClientModuleContext,
  ResourceSnapshot,
} from "./hostTypes";
import {
  capabilityKey,
  decodeConfidence,
  decodeJob,
  isConfirmationCancelled,
  matchesJobFilter,
  type ConfidenceDetails,
  type JobFilter,
  type JobsSnapshot,
  type OverviewSnapshot,
} from "./contract";
import {
  jobsAddress,
  overviewAddress,
  type ScientificComputeResourceContext,
} from "./resources";

const emptySnapshot: ResourceSnapshot<never> = {
  status: "none",
  value: undefined,
  failure: undefined,
};
const emptySource = {
  getSnapshot: () => emptySnapshot,
  subscribe: () => () => {},
};

function scoped(signal: AbortSignal, controller: AbortController): () => void {
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  return () => signal.removeEventListener("abort", abort);
}

function useResource<T>(
  ctx: ScientificComputeResourceContext,
  address: string | null,
): ResourceSnapshot<T> {
  const source = useMemo(
    () => (address ? ctx.resources.source<T>(address) : emptySource),
    [ctx, address],
  );
  const snapshot = useSyncExternalStore(
    source.subscribe,
    source.getSnapshot,
    source.getSnapshot,
  );
  useEffect(() => {
    if (!address) return;
    const controller = new AbortController();
    const unlink = scoped(ctx.signal, controller);
    const release = ctx.resources.pin(address, controller.signal);
    return () => {
      controller.abort();
      release();
      unlink();
    };
  }, [ctx, address]);
  return snapshot;
}

function useStickyResource<T>(
  ctx: ScientificComputeResourceContext,
  address: string | null,
  scopeKey: string,
): ResourceSnapshot<T> {
  const snapshot = useResource<T>(ctx, address);
  const [retained, setRetained] = useState<{ scope: string; value: T } | null>(
    null,
  );
  useEffect(() => {
    if (!address) {
      setRetained(null);
      return;
    }
    if (snapshot.value !== undefined) {
      setRetained({ scope: scopeKey, value: snapshot.value });
    }
  }, [address, scopeKey, snapshot.value]);
  if (!address) return snapshot;
  if (snapshot.value !== undefined) return snapshot;
  if (retained && retained.scope === scopeKey) {
    return {
      status: snapshot.status,
      value: retained.value,
      failure: snapshot.failure,
    };
  }
  return snapshot;
}

type ConnectionsContext = Pick<
  ClientModuleContext<never>,
  "connections" | "signal"
>;

function useConnections(ctx: ConnectionsContext) {
  const [value, setValue] = useState<ClientModuleConnection[]>([]);
  const [state, setState] = useState<"loading" | "live" | "failed">("loading");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const unlink = scoped(ctx.signal, controller);
    setState("loading");
    ctx.connections
      .list(capabilityKey, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          setValue(result);
          setState("live");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setValue([]);
          setState("failed");
        }
      });
    return () => {
      controller.abort();
      unlink();
    };
  }, [ctx, revision]);

  return {
    value,
    state,
    refresh: useCallback(() => setRevision((current) => current + 1), []),
  };
}

export interface ConfidenceLoadState {
  status: "loading" | "ready" | "error";
  data?: ConfidenceDetails;
  error?: string;
}

export type ScientificComputeContext = Pick<
  ClientModuleContext<never>,
  | "connections"
  | "resources"
  | "tools"
  | "scientificCompute"
  | "effect"
  | "signal"
>;

export function useScientificCompute(ctx: ScientificComputeContext) {
  const connections = useConnections(ctx);
  const [selectedId, setSelectedId] = useState("");
  const [selectionEpoch, setSelectionEpoch] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);
  const [filter, setFilter] = useState<JobFilter>("all");
  const [confidenceByJob, setConfidenceByJob] = useState<
    Record<string, ConfidenceLoadState>
  >({});
  const [expandedConfidenceJobs, setExpandedConfidenceJobs] = useState<
    Record<string, boolean>
  >({});
  const [cancellingJobId, setCancellingJobId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const selectedExists = connections.value.some((row) => row.id === selectedId);
  const connectionId = selectedExists
    ? selectedId
    : (connections.value.find((row) => row.state === "active")?.id ??
      connections.value[0]?.id ??
      "");
  const connection = connections.value.find((row) => row.id === connectionId);
  const available = connection?.state === "active";
  const scopeKey = available ? `${selectionEpoch}:${connectionId}` : "";

  const operationControllerRef = useRef<AbortController | null>(null);
  const cancellingRef = useRef(false);
  const confidenceRef = useRef<Record<string, ConfidenceLoadState>>({});
  const expandedRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    const controller = new AbortController();
    operationControllerRef.current = controller;
    cancellingRef.current = false;
    confidenceRef.current = {};
    expandedRef.current = {};
    const unlink = scoped(ctx.signal, controller);
    setConfidenceByJob({});
    setExpandedConfidenceJobs({});
    setCancellingJobId(null);
    setCancelError(null);
    return () => {
      controller.abort();
      if (operationControllerRef.current === controller) {
        operationControllerRef.current = null;
      }
      cancellingRef.current = false;
      unlink();
    };
  }, [ctx, connectionId, available]);

  const overview = useStickyResource<OverviewSnapshot>(
    ctx,
    connectionId && available
      ? overviewAddress(connectionId, refreshTick)
      : null,
    scopeKey,
  );
  const jobs = useStickyResource<JobsSnapshot>(
    ctx,
    connectionId && available ? jobsAddress(connectionId, refreshTick) : null,
    scopeKey,
  );

  const selectConnection = useCallback((id: string) => {
    setSelectedId(id);
    setSelectionEpoch((epoch) => epoch + 1);
  }, []);

  const refreshConnections = connections.refresh;
  const refresh = useCallback(() => {
    refreshConnections();
    setRefreshTick((tick) => tick + 1);
  }, [refreshConnections]);

  const jobItems = jobs.value?.list.jobs;
  const filteredJobs = useMemo(
    () => (jobItems ?? []).filter((job) => matchesJobFilter(job, filter)),
    [jobItems, filter],
  );

  const setConfidenceEntry = useCallback(
    (jobId: string, entry: ConfidenceLoadState) => {
      confidenceRef.current = { ...confidenceRef.current, [jobId]: entry };
      setConfidenceByJob((current) => ({ ...current, [jobId]: entry }));
    },
    [],
  );

  const setExpandedEntry = useCallback((jobId: string, expanded: boolean) => {
    expandedRef.current = { ...expandedRef.current, [jobId]: expanded };
    setExpandedConfidenceJobs((current) => ({ ...current, [jobId]: expanded }));
  }, []);

  const fetchConfidence = useCallback(
    async (jobId: string) => {
      const controller = operationControllerRef.current;
      if (
        !available ||
        !connectionId ||
        !controller ||
        controller.signal.aborted
      )
        return;
      setConfidenceEntry(jobId, { status: "loading" });
      try {
        const reply = await ctx.tools.call(
          {
            capabilityKey,
            connectionId,
            toolName: "scientific_compute.download_artifact",
            arguments: { job_id: jobId, artifact_id: "confidence.json" },
          },
          { signal: controller.signal },
        );
        const data = decodeConfidence(reply);
        if (controller.signal.aborted) return;
        setConfidenceEntry(jobId, { status: "ready", data });
      } catch (error) {
        if (controller.signal.aborted) return;
        setConfidenceEntry(jobId, {
          status: "error",
          error: error instanceof Error ? error.message : String(error),
        });
      }
    },
    [available, connectionId, ctx, setConfidenceEntry],
  );

  const toggleConfidence = useCallback(
    async (jobId: string) => {
      if (expandedRef.current[jobId]) {
        setExpandedEntry(jobId, false);
        return;
      }
      setExpandedEntry(jobId, true);
      const existing = confidenceRef.current[jobId];
      if (existing?.status === "ready" || existing?.status === "loading")
        return;
      await fetchConfidence(jobId);
    },
    [fetchConfidence, setExpandedEntry],
  );

  const retryConfidence = useCallback(
    async (jobId: string) => {
      if (confidenceRef.current[jobId]?.status === "loading") return;
      setExpandedEntry(jobId, true);
      await fetchConfidence(jobId);
    },
    [fetchConfidence, setExpandedEntry],
  );

  const canCancel = Boolean(available && connectionId && ctx.scientificCompute);

  const cancelJob = useCallback(
    async (jobId: string) => {
      const controller = operationControllerRef.current;
      if (
        !available ||
        !connectionId ||
        !ctx.scientificCompute ||
        !controller ||
        controller.signal.aborted ||
        cancellingRef.current
      )
        return;
      cancellingRef.current = true;
      setCancellingJobId(jobId);
      setCancelError(null);
      try {
        const reply = await ctx.scientificCompute.cancelJob(
          { connectionId, jobId },
          { signal: controller.signal },
        );
        decodeJob(reply);
        if (controller.signal.aborted) return;
        setCancellingJobId(null);
        setCancelError(null);
        setRefreshTick((tick) => tick + 1);
      } catch (error) {
        if (controller.signal.aborted) return;
        setCancellingJobId(null);
        if (isConfirmationCancelled(error)) {
          setCancelError(null);
          return;
        }
        setCancelError(error instanceof Error ? error.message : String(error));
      } finally {
        if (!controller.signal.aborted) {
          cancellingRef.current = false;
        }
      }
    },
    [available, connectionId, ctx],
  );

  const isRefreshing =
    connections.state === "loading" ||
    overview.status === "loading" ||
    jobs.status === "loading";

  return {
    connections,
    connectionId,
    selectConnection,
    available,
    overview,
    jobs,
    refresh,
    isRefreshing,
    filter,
    setFilter,
    filteredJobs,
    confidenceByJob,
    expandedConfidenceJobs,
    toggleConfidence,
    retryConfidence,
    canCancel,
    cancellingJobId,
    cancelError,
    cancelJob,
  };
}

export type ScientificComputeModel = ReturnType<typeof useScientificCompute>;
