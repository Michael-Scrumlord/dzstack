export interface Limits {
  /** Maximum immediately usable tokens. The bucket starts at this value. */
  readonly burst: number;
  /** Time needed to restore one token while below burst. */
  readonly refillEveryMs: number;
  /** Maximum weighted usage over the trailing window. */
  readonly quota: number;
  readonly windowMs: number;
}

export interface PolicyConfig {
  readonly account: Limits;
  /** Exact route names, as supplied in requests. */
  readonly routes: Readonly<Record<string, Limits>>;
  /** One shared route policy for names that aren't configured. */
  readonly fallback: Limits;
}

export type Clock = () => number;

export interface RouteKey {
  readonly key: string;
  readonly route: string;
}

export interface Request extends RouteKey {
  readonly units?: number;
}

export interface Remaining {
  readonly tokens: number;
  readonly quota: number;
}

export interface Availability {
  readonly account: Remaining;
  readonly route: Remaining;
}

export interface Reservation {
  commit(): boolean;
  refund(): boolean;
}

export interface Denial {
  readonly allowed: false;
  readonly retryAtMs: number | null;
}

export interface Grant {
  readonly allowed: true;
  readonly reservation: Reservation;
}

export type Decision = Grant | Denial;

export interface StatusResult {
  readonly status: number;
}

export type GuardResult<T extends StatusResult> =
  | Denial
  | { readonly allowed: true; readonly value: T };
