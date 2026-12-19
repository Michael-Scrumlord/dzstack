import { Keys } from './keys.ts';
import { nonnegativeInteger } from './types.ts';
import type {
  DirectoryRow,
  LookupResult,
  Waypoint,
} from './types.ts';

export interface BatchPlan {
  readonly positions: readonly { requested: string; key: string }[];
  readonly keys: readonly string[];
}

export function planBatch(requested: readonly string[], keys: Keys): BatchPlan {
  const positions: { requested: string; key: string }[] = [];
  const distinct = new Set<string>();

  for (const spelling of requested) {
    const key = keys.resolve(spelling);
    positions.push({ requested: spelling, key });
    distinct.add(key);
  }

  return { positions, keys: [...distinct] };
}

export interface LoadedWaypoint {
  readonly waypoint: Waypoint | null;
  readonly ttlMs: number;
}

/**
 * Validate the entire response before the caller commits any rows. An omission
 * is a directory miss. Duplicate or unasked-for keys indicate a backend error.
 */
export function acceptBatch(
  asked: readonly string[],
  rows: readonly DirectoryRow[],
  foundTtlMs: number,
  missingTtlMs: number,
): Map<string, LoadedWaypoint> {
  const unfilled = new Set(asked);
  const loaded = new Map<string, LoadedWaypoint>();

  for (const row of rows) {
    if (!unfilled.delete(row.key)) {
      throw new TypeError('Unexpected waypoint in directory response');
    }
    const { waypoint } = row;
    if (
      waypoint === null ||
      typeof waypoint !== 'object' ||
      typeof waypoint.label !== 'string' ||
      typeof waypoint.region !== 'string'
    ) {
      throw new TypeError('Invalid waypoint in directory response');
    }
    const ttlMs = row.ttlMs === undefined
      ? foundTtlMs
      : nonnegativeInteger(row.ttlMs, 'Waypoint TTL');
    loaded.set(row.key, { waypoint, ttlMs });
  }

  for (const key of unfilled) {
    loaded.set(key, { waypoint: null, ttlMs: missingTtlMs });
  }

  return loaded;
}

export function assemble(
  positions: BatchPlan['positions'],
  values: ReadonlyMap<string, Waypoint | null>,
): LookupResult[] {
  return positions.map(({ requested, key }) => ({
    requested,
    key,
    waypoint: values.get(key) ?? null,
  }));
}
