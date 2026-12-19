import assert from "node:assert/strict";
import test from "node:test";
import { roomy, setup, target } from "./helpers.ts";

test("a transient named-route denial leaves shared account capacity available", () => {
  const exportLimits = { burst: 2, refillEveryMs: 9, quota: 5, windowMs: 30 };
  const { limiter, reserve } = setup({ routes: { export: exportLimits } });
  reserve(2).commit();

  const before = limiter.inspect(target);
  for (let attempt = 0; attempt < 3; attempt++) {
    assert.deepEqual(limiter.reserve(target), { allowed: false, retryAtMs: 9 });
  }
  assert.deepEqual(limiter.inspect(target), before);

  const sibling = { ...target, route: "stream" };
  reserve(38, sibling).commit();
  assert.equal(limiter.inspect(sibling).account.tokens, 0);
  assert.deepEqual(limiter.inspect(target).route, { tokens: 0, quota: 3 });
  assert.equal(limiter.inspect({ ...target, key: "another" }).route.tokens, 2);
});

test("an account denial leaves route capacity and quota untouched", () => {
  const account = { ...roomy, quota: 3, windowMs: 20 };
  const { limiter, reserve, time } = setup({
    account,
    routes: { export: roomy },
  });
  reserve(3, { ...target, route: "other" }).commit();
  const before = limiter.inspect(target);
  assert.deepEqual(limiter.reserve({ ...target, units: 3 }), {
    allowed: false,
    retryAtMs: 20,
  });
  assert.deepEqual(limiter.inspect(target), before);
  time(20);
  reserve(3).commit();
  assert.equal(limiter.inspect(target).route.quota, roomy.quota - 3);
});

test("a permanent route limit beats a temporal account limit", () => {
  const account = { ...roomy, burst: 6 };
  const { limiter, reserve, time } = setup({
    account,
    routes: {
      export: { ...roomy, burst: 2 },
      summary: { ...roomy, quota: 2 },
    },
  });
  reserve(6, { ...target, route: "background" }).commit();

  for (const now of [0, 30]) {
    time(now);
    for (const route of ["export", "summary"]) {
      const request = { ...target, route, units: 3 };
      const before = limiter.inspect(request);
      assert.deepEqual(limiter.reserve(request), { allowed: false, retryAtMs: null });
      assert.deepEqual(limiter.inspect(request), before);
    }
  }
});

test("a permanent account quota beats a temporal route limit", () => {
  const account = { ...roomy, quota: 3 };
  const fallback = { ...roomy, burst: 4 };
  const { limiter, reserve } = setup({ account, fallback });
  reserve(3).commit();
  const before = limiter.inspect(target);
  assert.deepEqual(limiter.reserve({ ...target, units: 4 }), {
    allowed: false,
    retryAtMs: null,
  });
  assert.deepEqual(limiter.inspect(target), before);
});

test("rejections for one fallback name never debit the shared fallback group", () => {
  const fallback = { burst: 4, refillEveryMs: 1, quota: 3, windowMs: 20 };
  const { limiter, reserve, time } = setup({ fallback, routes: { named: fallback } });
  reserve(3).commit();
  time(5);
  const alias = { ...target, route: "unconfigured" };
  const before = limiter.inspect(alias);
  assert.deepEqual(limiter.reserve(alias), { allowed: false, retryAtMs: 20 });
  assert.deepEqual(limiter.inspect(alias), before);
  reserve(1, { ...target, route: "named" }).commit();
  assert.equal(limiter.inspect(alias).route.quota, 0);
});
