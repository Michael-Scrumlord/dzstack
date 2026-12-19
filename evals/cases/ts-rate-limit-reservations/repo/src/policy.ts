import type { Limits, PolicyConfig, Request, RouteKey } from "./types.ts";

const MAX_UNITS = 1_000_000;
const MAX_INTERVAL_MS = 1_000_000_000;

function within(value: number, max: number, field: string): number {
  if (!Number.isSafeInteger(value) || value <= 0 || value > max) {
    throw new RangeError(`${field} must be an integer between 1 and ${max}`);
  }
  return value;
}

function copyLimits(limits: Limits, name: string): Limits {
  return {
    burst: within(limits.burst, MAX_UNITS, `${name}.burst`),
    refillEveryMs: within(
      limits.refillEveryMs,
      MAX_INTERVAL_MS,
      `${name}.refillEveryMs`,
    ),
    quota: within(limits.quota, MAX_UNITS, `${name}.quota`),
    windowMs: within(limits.windowMs, MAX_INTERVAL_MS, `${name}.windowMs`),
  };
}

function requireName(value: string, field: string): void {
  if (typeof value !== "string" || value.length === 0) {
    throw new TypeError(`${field} must be a nonempty string`);
  }
}

export function validateKey(input: RouteKey): void {
  requireName(input.key, "key");
  requireName(input.route, "route");
}

export function readUnits(input: Request): number {
  const units = input.units === undefined ? 1 : input.units;
  return within(units, Number.MAX_SAFE_INTEGER, "units");
}

/**
 * Each copied limits object is also the identity of its route policy. Unknown
 * names resolve to the same object, even if a named route has identical limits.
 */
export class PolicyTable {
  readonly account: Limits;
  private readonly routes = new Map<string, Limits>();
  private readonly fallback: Limits;

  constructor(config: PolicyConfig) {
    this.account = copyLimits(config.account, "account");
    this.fallback = copyLimits(config.fallback, "fallback");
    for (const [name, limits] of Object.entries(config.routes)) {
      requireName(name, "route");
      this.routes.set(name, copyLimits(limits, `routes.${name}`));
    }
  }

  forRoute(name: string): Limits {
    return this.routes.get(name) ?? this.fallback;
  }
}
