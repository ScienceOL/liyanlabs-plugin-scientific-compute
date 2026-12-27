import type {
  ClientModuleContext,
  ClientModuleToolResult,
} from "./hostTypes";
import {
  capabilityKey,
  decodeJobList,
  decodeOverview,
  type JobsSnapshot,
  type OverviewSnapshot,
} from "./contract";

export type ScientificComputeResourceContext = Pick<
  ClientModuleContext<never>,
  "resources" | "tools" | "signal" | "effect"
>;

export const pollIntervalMs = 15000;

const root = `liyanlabs-resource://${capabilityKey}/`;

type Snapshot = OverviewSnapshot | JobsSnapshot;

const resourceSpecs: Record<
  string,
  {
    toolName: string;
    decode: (result: ClientModuleToolResult) => Snapshot;
  }
> = {
  "/overview": {
    toolName: "scientific_compute.get_overview",
    decode: (result) => ({
      overview: decodeOverview(result),
      receivedAt: Date.now(),
    }),
  },
  "/jobs": {
    toolName: "scientific_compute.list_jobs",
    decode: (result) => ({
      list: decodeJobList(result),
      receivedAt: Date.now(),
    }),
  },
};

function buildAddress(path: string, params: Record<string, string>): string {
  return root + path + "?" + new URLSearchParams(params).toString();
}

export function overviewAddress(connection: string, refreshTick = 0): string {
  return buildAddress("overview", {
    connection,
    refresh: String(refreshTick),
  });
}

export function jobsAddress(connection: string, refreshTick = 0): string {
  return buildAddress("jobs", {
    connection,
    refresh: String(refreshTick),
  });
}

function sleep(signal: AbortSignal, delay: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(finish, delay);
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    }
    signal.addEventListener("abort", finish, { once: true });
    if (signal.aborted) finish();
  });
}

function parseAddress(address: string): { connection: string; url: URL } {
  const url = new URL(address);
  const connection = url.searchParams.get("connection");
  if (
    url.protocol !== "liyanlabs-resource:" ||
    url.hostname !== capabilityKey ||
    !connection
  )
    throw new Error("Select a connected Launch Scientific Compute device");
  return { connection, url };
}

export function registerScientificComputeResources(
  ctx: ScientificComputeResourceContext,
): void {
  ctx.resources.register<Snapshot>({
    protocol: capabilityKey,
    async *open(address, { signal }) {
      try {
        const { connection, url } = parseAddress(address);
        const spec = Object.hasOwn(resourceSpecs, url.pathname)
          ? resourceSpecs[url.pathname]
          : undefined;
        if (!spec) throw new Error("Unknown scientific compute resource");
        while (!signal.aborted) {
          try {
            const result = await ctx.tools.call(
              {
                capabilityKey,
                connectionId: connection,
                toolName: spec.toolName,
                arguments: {},
              },
              { signal },
            );
            yield { ok: true, value: spec.decode(result) };
          } catch (error) {
            if (signal.aborted) return;
            yield { ok: false, error };
          }
          await sleep(signal, pollIntervalMs);
        }
      } catch (error) {
        if (!signal.aborted) yield { ok: false, error };
      }
    },
  });
}
