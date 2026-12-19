/** A published location in the waypoint directory. */
export interface Waypoint {
  readonly label: string;
  readonly region: string;
}

export interface DirectoryRow {
  /** The canonical key delivered to the backend on this call. */
  readonly key: string;
  readonly waypoint: Waypoint;
  /** Optional override for the configured TTL of a found waypoint. */
  readonly ttlMs?: number;
}

export type DirectoryLoader = (
  keys: readonly string[],
) => Promise<readonly DirectoryRow[]>;

/** The requested spelling is returned verbatim, even for aliases and misses. */
export interface LookupResult {
  readonly requested: string;
  readonly key: string;
  readonly waypoint: Waypoint | null;
}

export interface CacheState {
  readonly resident: number;
  readonly inFlight: number;
}

export type CacheWork = 'expiry' | 'eviction';

export interface DirectoryOptions {
  readonly load: DirectoryLoader;
  readonly capacity: number;
  readonly foundTtlMs: number;
  readonly missingTtlMs: number;
  readonly defaultArea: string;
  /** Aliases match areas after folding, and map directly to their final area. */
  readonly areaAliases?: Readonly<Record<string, string>>;
  /** A pure case/Unicode folding function. Defaults to NFKC and lowercase. */
  readonly fold?: (part: string) => string;
  /** A nondecreasing integer clock in milliseconds. Defaults to Date.now. */
  readonly now?: () => number;
  /** Diagnostic callback for expiry and eviction work. See the README. */
  readonly onCacheWork?: (kind: CacheWork) => void;
}

export function nonnegativeInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a nonnegative safe integer`);
  }
  return value;
}
