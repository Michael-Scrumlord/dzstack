import assert from "node:assert/strict";
import test from "node:test";
import { RateLimiter } from "../src/index.ts";
import type { Limits, PolicyConfig, Request } from "../src/index.ts";

const account = { burst: 8, refillEveryMs: 10, quota: 20, windowMs: 100 };
const exportLimits = { burst: 4, refillEveryMs: 10, quota: 10, windowMs: 100 };
const fallback = { burst: 3, refillEveryMs: 10, quota: 10, windowMs: 100 };

function setup(config: PolicyConfig = {
  account,
  routes: { export: exportLimits },
  fallback,
}) {
  let now = 0;
  return {
    limiter: new RateLimiter(config, () => now),
    setTime(value: number) {
      now = value;
    },
  };
}

const request: Request = { key: "west", route: "export" };

test("a first reservation defaults to one unit in each scope", () => {
  const { limiter } = setup();
  const decision = limiter.reserve(request);
  assert.equal(decision.allowed, true);
  assert.deepEqual(limiter.inspect(request), {
    account: { tokens: 7, quota: 19 },
    route: { tokens: 3, quota: 9 },
  });
});

test("route usage is isolated while account usage is shared", () => {
  const { limiter } = setup();
  assert.equal(limiter.reserve({ ...request, units: 2 }).allowed, true);

  const other = limiter.inspect({ ...request, route: "search" });
  assert.deepEqual(other, {
    account: { tokens: 6, quota: 18 },
    route: { tokens: 3, quota: 10 },
  });
  assert.deepEqual(limiter.inspect({ ...request, key: "east" }), {
    account: { tokens: 8, quota: 20 },
    route: { tokens: 4, quota: 10 },
  });
});

test("unconfigured route names share a fallback policy", () => {
  const { limiter } = setup();
  assert.equal(limiter.reserve({ ...request, route: "search" }).allowed, true);
  const remaining = limiter.inspect({ ...request, route: "reports" });
  assert.deepEqual(remaining.route, { tokens: 2, quota: 9 });
});

test("limits are captured when the limiter is constructed", () => {
  const editable = { ...exportLimits };
  const { limiter } = setup({ account, routes: { export: editable }, fallback });
  editable.burst = 1;
  assert.equal(limiter.inspect(request).route.tokens, 4);
});

test("a single token refills on the interval boundary", () => {
  const { limiter, setTime } = setup();
  assert.equal(limiter.reserve({ ...request, units: 4 }).allowed, true);

  setTime(9);
  assert.deepEqual(limiter.reserve(request), { allowed: false, retryAtMs: 10 });
  setTime(10);
  assert.equal(limiter.reserve(request).allowed, true);
});

test("rolling charges expire on the inclusive expiry timestamp", () => {
  const limits: Limits = { burst: 5, refillEveryMs: 1, quota: 2, windowMs: 20 };
  const { limiter, setTime } = setup({ account: limits, routes: {}, fallback: limits });
  assert.equal(limiter.reserve({ ...request, units: 2 }).allowed, true);

  setTime(19);
  assert.deepEqual(limiter.reserve(request), { allowed: false, retryAtMs: 20 });
  setTime(20);
  assert.equal(limiter.reserve({ ...request, units: 2 }).allowed, true);
});

test("a reservation larger than account burst cannot be retried", () => {
  const { limiter } = setup();
  assert.deepEqual(limiter.reserve({ ...request, units: 9 }), {
    allowed: false,
    retryAtMs: null,
  });
  assert.equal(limiter.inspect(request).account.tokens, 8);
});

test("an immediate refund restores both scopes and can only settle once", () => {
  const { limiter } = setup();
  const original = limiter.inspect(request);
  const grant = limiter.reserve({ ...request, units: 3 });
  assert.ok(grant.allowed);
  assert.equal(grant.reservation.refund(), true);
  assert.equal(grant.reservation.refund(), false);
  assert.equal(grant.reservation.commit(), false);
  assert.deepEqual(limiter.inspect(request), original);
});

test("committing leaves the charge in place", () => {
  const { limiter } = setup();
  const grant = limiter.reserve(request);
  assert.ok(grant.allowed);
  assert.equal(grant.reservation.commit(), true);
  assert.equal(grant.reservation.commit(), false);
  assert.equal(grant.reservation.refund(), false);
  assert.equal(limiter.inspect(request).route.quota, 9);
});

test("the limiter does not rewind on a clock regression", () => {
  const { limiter, setTime } = setup();
  setTime(100);
  assert.ok(limiter.reserve({ ...request, units: 4 }).allowed);
  setTime(50);
  assert.deepEqual(limiter.reserve(request), { allowed: false, retryAtMs: 110 });
});

test("invalid requests are rejected before any usage is recorded", () => {
  const { limiter } = setup();
  assert.throws(() => limiter.reserve({ ...request, key: "" }), TypeError);
  assert.throws(() => limiter.reserve({ ...request, units: 1.5 }), RangeError);
  assert.deepEqual(limiter.inspect(request), {
    account: { tokens: 8, quota: 20 },
    route: { tokens: 4, quota: 10 },
  });
});
