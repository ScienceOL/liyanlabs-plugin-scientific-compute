import type {
  ClientModuleAccessContext,
  ClientModuleAccessSnapshot,
  PluginResources,
  ResourceProvider,
  ResourceSnapshot,
  ResourceSource,
} from "./hostTypes";

export class ClientModuleConfirmationCancelled extends Error {
  readonly code = "client_module_confirmation_cancelled";
  constructor() {
    super("Client module confirmation cancelled");
    this.name = "ClientModuleConfirmationCancelled";
  }
}

export type PluginDisposer = () => void | Promise<void>;

export class PluginLifecycle {
  private readonly controller = new AbortController();
  private readonly disposers = new Set<() => Promise<void>>();
  private disposal: Promise<void> | undefined;
  private closed = false;

  readonly signal = this.controller.signal;

  readonly effect = (
    setup: () => void | PluginDisposer,
  ): (() => Promise<void>) => {
    if (this.closed) throw new Error("Plugin activation has been disposed");
    const cleanup = setup();
    let task: Promise<void> | undefined;
    const dispose = (): Promise<void> => {
      if (!task) {
        task = Promise.resolve()
          .then(() => cleanup?.())
          .finally(() => {
            this.disposers.delete(dispose);
          });
      }
      return task;
    };
    this.disposers.add(dispose);
    return dispose;
  };

  readonly dispose = (): Promise<void> => {
    if (this.disposal) return this.disposal;
    this.closed = true;
    this.disposal = Promise.resolve().then(async () => {
      const pending = [...this.disposers].reverse();
      const errors: unknown[] = [];
      for (const dispose of pending) {
        try {
          await dispose();
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length)
        throw new AggregateError(errors, "Plugin cleanup failed");
    });
    this.controller.abort();
    return this.disposal;
  };
}

interface RecordState {
  protocol: string | undefined;
  snapshot: ResourceSnapshot<unknown>;
  source: ResourceSource<unknown>;
  listeners: Set<() => void>;
  holders: number;
  controller?: AbortController;
}

const idle = (status: "none" | "loading"): ResourceSnapshot<unknown> => ({
  status,
  value: undefined,
  failure: undefined,
});

function protocolOf(address: string): string | undefined {
  try {
    const url = new URL(address);
    return url.protocol === "liyanlabs-resource:" && url.hostname
      ? url.hostname.toLowerCase()
      : undefined;
  } catch {
    return undefined;
  }
}

export class ResourceRegistry {
  private readonly providers = new Map<string, ResourceProvider>();
  private readonly records = new Map<string, RecordState>();

  scope(
    lifecycle: Pick<PluginLifecycle, "signal" | "effect">,
  ): PluginResources {
    return {
      source: this.source,
      pin: (address, signal) => {
        if (signal.aborted) return () => {};
        const remove = lifecycle.effect(() => this.pin(address, signal));
        return () => {
          void remove().catch(() => {});
        };
      },
      register: (provider) =>
        lifecycle.effect(() => {
          const protocol = provider.protocol;
          if (!/^[a-z][a-z0-9-]*$/.test(protocol))
            throw new Error("Invalid resource protocol");
          if (this.providers.has(protocol))
            throw new Error(
              `Resource protocol "${protocol}" is already registered`,
            );
          this.providers.set(protocol, provider);
          for (const [address, record] of this.records) {
            if (record.protocol !== protocol) continue;
            if (record.holders) this.start(address, record);
            else this.publish(record, idle("loading"));
          }
          const remove = () => {
            if (this.providers.get(protocol) !== provider) return;
            this.providers.delete(protocol);
            for (const record of this.records.values()) {
              if (record.protocol !== protocol) continue;
              this.stop(record);
              this.publish(record, idle("none"));
            }
          };
          lifecycle.signal.addEventListener("abort", remove, { once: true });
          if (lifecycle.signal.aborted) remove();
          return () => {
            lifecycle.signal.removeEventListener("abort", remove);
            remove();
          };
        }),
    };
  }

  readonly source = <T = unknown>(address: string): ResourceSource<T> =>
    this.record(address).source as ResourceSource<T>;

  readonly pin = (address: string, signal: AbortSignal): (() => void) => {
    if (signal.aborted) return () => {};
    const record = this.record(address);
    this.hold(address, record);
    let held = true;
    const release = () => {
      if (!held) return;
      held = false;
      signal.removeEventListener("abort", release);
      this.release(record);
    };
    signal.addEventListener("abort", release, { once: true });
    return release;
  };

  private record(address: string): RecordState {
    const existing = this.records.get(address);
    if (existing) return existing;
    const protocol = protocolOf(address);
    const record: RecordState = {
      protocol,
      holders: 0,
      listeners: new Set(),
      snapshot: idle(
        protocol && this.providers.has(protocol) ? "loading" : "none",
      ),
      source: {
        getSnapshot: () => record.snapshot,
        subscribe: (listener) => {
          record.listeners.add(listener);
          this.hold(address, record);
          let held = true;
          return () => {
            if (!held) return;
            held = false;
            record.listeners.delete(listener);
            this.release(record);
          };
        },
      },
    };
    this.records.set(address, record);
    return record;
  }

  private hold(address: string, record: RecordState): void {
    if (++record.holders === 1) this.start(address, record);
  }

  private release(record: RecordState): void {
    if (--record.holders > 0) return;
    this.stop(record);
    this.publish(
      record,
      idle(
        record.protocol && this.providers.has(record.protocol)
          ? "loading"
          : "none",
      ),
    );
  }

  private stop(record: RecordState): void {
    record.controller?.abort();
    record.controller = undefined;
  }

  private publish(
    record: RecordState,
    snapshot: ResourceSnapshot<unknown>,
  ): void {
    record.snapshot = snapshot;
    for (const listener of [...record.listeners]) {
      listener();
    }
  }

  private start(address: string, record: RecordState): void {
    const provider = record.protocol && this.providers.get(record.protocol);
    if (!provider) return;
    const controller = new AbortController();
    record.controller = controller;
    this.publish(record, idle("loading"));
    void this.consume(address, record, provider, controller.signal);
  }

  private async consume(
    address: string,
    record: RecordState,
    provider: ResourceProvider,
    signal: AbortSignal,
  ): Promise<void> {
    try {
      for await (const frame of provider.open(address, { signal })) {
        if (signal.aborted) break;
        this.publish(
          record,
          frame.ok
            ? { status: "live", value: frame.value, failure: undefined }
            : {
                status: "failed",
                value: record.snapshot.value,
                failure: frame.error,
              },
        );
      }
    } catch (error) {
      if (!signal.aborted)
        this.publish(record, {
          status: "failed",
          value: record.snapshot.value,
          failure: error,
        });
    }
  }
}

export function personalScopeId(installationId: string): string {
  return `personal:${installationId}`;
}

export function createPersonalClientModuleAccess(): ClientModuleAccessContext {
  const snapshot: ClientModuleAccessSnapshot = {
    mode: "personal",
    role: "manager",
    isOwner: true,
    canOperate: true,
    canManage: true,
  };
  return {
    ...snapshot,
    subscribe: () => () => {},
    getSnapshot: () => snapshot,
  };
}
