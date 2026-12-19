import { acceptBatch, assemble, planBatch } from './batch.ts';
import { Keys } from './keys.ts';
import { Residents } from './residents.ts';
import { nonnegativeInteger } from './types.ts';
import type {
  CacheState,
  DirectoryLoader,
  DirectoryOptions,
  LookupResult,
  Waypoint,
} from './types.ts';

interface Pending {
  readonly result: Promise<Waypoint | null>;
  readonly resolve: (value: Waypoint | null) => void;
  readonly reject: (error: unknown) => void;
}

function pendingResult(): Pending {
  // The executor runs synchronously and installs both callbacks.
  let resolve!: Pending['resolve'];
  let reject!: Pending['reject'];
  const result = new Promise<Waypoint | null>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { result, resolve, reject };
}

export class WaypointDirectory {
  private readonly keys: Keys;
  private readonly residents: Residents<Waypoint | null>;
  private readonly pending = new Map<string, Pending>();
  private readonly now: () => number;
  private readonly load: DirectoryLoader;
  private readonly foundTtlMs: number;
  private readonly missingTtlMs: number;

  constructor(options: DirectoryOptions) {
    const capacity = nonnegativeInteger(options.capacity, 'Capacity');
    this.foundTtlMs = nonnegativeInteger(options.foundTtlMs, 'Found TTL');
    this.missingTtlMs = nonnegativeInteger(options.missingTtlMs, 'Missing TTL');
    this.keys = new Keys(options.defaultArea, options.areaAliases, options.fold);
    this.residents = new Residents(capacity, options.onCacheWork);
    this.now = options.now ?? Date.now;
    this.load = options.load;
  }

  async lookup(reference: string): Promise<LookupResult> {
    const [result] = await this.lookupMany([reference]);
    return result;
  }

  async lookupMany(references: readonly string[]): Promise<LookupResult[]> {
    const plan = planBatch(references, this.keys);
    if (plan.keys.length === 0) {
      return [];
    }

    const time = this.now();
    const values = new Map<string, Waypoint | null>();
    const waiting: Promise<void>[] = [];
    const owned = new Map<string, Pending>();

    // Order is significant for LRU promotion. Each canonical key gets one
    // turn, including when another spelling appears near the end of the batch.
    for (const key of plan.keys) {
      const hit = this.residents.get(key, time);
      if (hit !== undefined) {
        values.set(key, hit);
        continue;
      }

      let pending = this.pending.get(key);
      if (pending === undefined) {
        pending = pendingResult();
        this.pending.set(key, pending);
        owned.set(key, pending);
      }
      waiting.push(pending.result.then((waypoint) => {
        values.set(key, waypoint);
      }));
    }

    const allResults = Promise.all(waiting);
    if (owned.size > 0) {
      void this.fetch(owned);
    }
    await allResults;
    return assemble(plan.positions, values);
  }

  invalidate(reference: string): void {
    const key = this.keys.resolve(reference);
    this.residents.delete(key);
    this.pending.delete(key);
  }

  clear(): void {
    this.residents.clear();
    this.pending.clear();
  }

  state(): CacheState {
    return {
      resident: this.residents.size(this.now()),
      inFlight: this.pending.size,
    };
  }

  private async fetch(owned: ReadonlyMap<string, Pending>): Promise<void> {
    const keys = [...owned.keys()];
    try {
      const rows = await this.load([...keys]);
      const loaded = acceptBatch(keys, rows, this.foundTtlMs, this.missingTtlMs);
      const time = this.now();

      // Backend order is arbitrary. Commit in requested order to keep LRU
      // stable. Detached callers still receive their results, but their
      // completions cannot overwrite a replacement or refill a cleared cache.
      for (const key of keys) {
        const pending = owned.get(key)!;
        const { waypoint, ttlMs } = loaded.get(key)!;
        if (this.pending.get(key) === pending) {
          this.residents.write(key, waypoint, time, ttlMs);
          this.pending.delete(key);
        }
        pending.resolve(waypoint);
      }
    } catch (error) {
      for (const [key, pending] of owned) {
        if (this.pending.get(key) === pending) {
          this.pending.delete(key);
        }
        pending.reject(error);
      }
    }
  }
}
