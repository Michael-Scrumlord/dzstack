import assert from "node:assert/strict";
import test from "node:test";
import { roomy, setup, target } from "./helpers.ts";

test("spending from full starts refill at the debit and partial observations do not shift it", () => {
  const limits = { ...roomy, burst: 3, refillEveryMs: 10 };
  const { limiter, reserve, time } = setup({ account: limits, fallback: limits }, 101);

  assert.equal(limiter.inspect(target).route.tokens, 3);
  time(108);
  reserve(3).commit();
  time(117);
  assert.deepEqual(limiter.reserve(target), { allowed: false, retryAtMs: 118 });
  time(131);
  assert.equal(limiter.inspect(target).route.tokens, 2);
  reserve(1).commit();
  time(137);
  assert.equal(limiter.inspect(target).account.tokens, 1);
  time(140);
  assert.equal(limiter.inspect(target).route.tokens, 2);
  assert.deepEqual(limiter.reserve({ ...target, units: 3 }), {
    allowed: false,
    retryAtMs: 148,
  });
  time(1023);
  reserve(3).commit();
  time(1032);
  assert.deepEqual(limiter.reserve(target), { allowed: false, retryAtMs: 1033 });
});

for (const scenario of [
  { blocking: "account burst", intervals: [30, 9], windows: [25, 40], at: 120 },
  { blocking: "account quota", intervals: [9, 8], windows: [90, 40], at: 94 },
  { blocking: "route burst", intervals: [9, 30], windows: [40, 35], at: 120 },
  { blocking: "route quota", intervals: [9, 8], windows: [25, 90], at: 94 },
]) {
  test(`retry time is set by the ${scenario.blocking} when all four rules block`, () => {
    const { limiter, reserve, time } = setup({
      account: { burst: 6, quota: 6, refillEveryMs: scenario.intervals[0], windowMs: scenario.windows[0] },
      fallback: { burst: 6, quota: 6, refillEveryMs: scenario.intervals[1], windowMs: scenario.windows[1] },
    });
    reserve(2).commit();
    time(4);
    reserve(3).commit();

    const request = { ...target, units: 5 };
    time(5);
    assert.deepEqual(limiter.reserve(request), { allowed: false, retryAtMs: scenario.at });
    time(scenario.at - 1);
    assert.deepEqual(limiter.reserve(request), { allowed: false, retryAtMs: scenario.at });
    time(scenario.at);
    assert.equal(limiter.reserve(request).allowed, true);
  });
}

test("quota retry includes all weighted charges expiring at a shared boundary", () => {
  const limits = { burst: 12, quota: 9, refillEveryMs: 1, windowMs: 20 };
  const { limiter, reserve, time } = setup({ account: limits, fallback: limits }, 2);
  reserve(2).commit();
  reserve(3).commit();
  time(6);
  reserve(4).commit();
  time(13);
  assert.deepEqual(limiter.reserve({ ...target, units: 5 }), {
    allowed: false,
    retryAtMs: 22,
  });
  assert.deepEqual(limiter.reserve({ ...target, units: 6 }), {
    allowed: false,
    retryAtMs: 26,
  });
  time(22);
  assert.equal(limiter.inspect(target).route.quota, 5);
  reserve(5).commit();
});

test("a retry can extend well beyond a single refill without restarting the schedule", () => {
  const limits = {
    burst: 900_000,
    quota: 1_000_000,
    refillEveryMs: 1_000_000_000,
    windowMs: 1_000_000_000,
  };
  const start = 7_999_995_000_000_000;
  const { limiter, reserve, time } = setup({ account: limits, fallback: limits }, start);
  reserve(800_000).commit();
  time(start + 2_500_000_000);
  assert.equal(limiter.inspect(target).account.tokens, 100_002);
  assert.deepEqual(limiter.reserve({ ...target, units: 899_999 }), {
    allowed: false,
    retryAtMs: start + 799_999 * limits.refillEveryMs,
  });
});
