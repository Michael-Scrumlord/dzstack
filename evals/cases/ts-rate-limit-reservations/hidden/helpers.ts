import assert from "node:assert/strict";
import { RateLimiter } from "../src/index.ts";
import type { Limits, PolicyConfig, Reservation } from "../src/index.ts";

export const roomy: Limits = {
  burst: 40,
  refillEveryMs: 5,
  quota: 100,
  windowMs: 100,
};

export const target = { key: "customer", route: "export" };

export function setup(config: Partial<PolicyConfig> = {}, initial = 0) {
  let now = initial;
  const limiter = new RateLimiter({
    account: roomy,
    routes: {},
    fallback: roomy,
    ...config,
  }, () => now);
  return {
    limiter,
    time(value: number) {
      now = value;
    },
    reserve(units: number, request = target): Reservation {
      const result = limiter.reserve({ ...request, units });
      assert.equal(result.allowed, true, `expected admission at ${now}ms`);
      assert.ok(result.allowed);
      return result.reservation;
    },
  };
}
