import assert from "node:assert/strict";
import test from "node:test";
import { runWithLimit } from "../src/index.ts";
import { roomy, setup, target } from "./helpers.ts";

for (const [accountWindow, routeWindow] of [[20, 50], [50, 20], [20, 20]]) {
  test(`late refund with account window ${accountWindow} and route window ${routeWindow}`, () => {
    const account = { burst: 10, refillEveryMs: 10, quota: 20, windowMs: accountWindow };
    const fallback = { ...account, windowMs: routeWindow };
    const { limiter, reserve, time } = setup({ account, fallback });
    const old = reserve(4);
    time(12);
    reserve(2).commit();
    time(20);
    assert.equal(old.refund(), true);
    assert.equal(old.refund(), false);
    assert.equal(old.commit(), false);

    const after = { tokens: 10, quota: 18 };
    assert.deepEqual(limiter.inspect(target), { account: after, route: after });

    time(32);
    assert.equal(limiter.inspect(target).account.quota, accountWindow === 20 ? 20 : 18);
    assert.equal(limiter.inspect(target).route.quota, routeWindow === 20 ? 20 : 18);
    time(62);
    assert.deepEqual(limiter.inspect(target), {
      account: { tokens: 10, quota: 20 },
      route: { tokens: 10, quota: 20 },
    });
  });
}

test("refunding a live charge preserves a later charge in both windows", () => {
  const limits = { ...roomy, windowMs: 20 };
  const { limiter, reserve, time } = setup({ account: limits, fallback: limits });
  const old = reserve(2);
  time(8);
  reserve(3).commit();
  time(9);
  assert.equal(old.refund(), true);
  assert.equal(limiter.inspect(target).account.quota, limits.quota - 3);
  assert.deepEqual(limiter.reserve({ ...target, units: roomy.burst + 1 }), {
    allowed: false, retryAtMs: null,
  });
  time(20);
  assert.equal(limiter.inspect(target).route.quota, limits.quota - 3);
  assert.equal(limiter.inspect(target).account.quota, limits.quota - 3);
  time(28);
  assert.equal(limiter.inspect(target).route.quota, limits.quota);
});

test("a refunded quota charge contributes no units to a later retry calculation", () => {
  const limits = { burst: 12, refillEveryMs: 1, quota: 8, windowMs: 20 };
  const { limiter, reserve, time } = setup({ account: limits, fallback: limits });
  const old = reserve(3);
  time(4);
  reserve(2).commit();
  time(6);
  reserve(3).commit();
  assert.equal(old.refund(), true);
  time(14);
  const request = { ...target, units: 6 };
  assert.deepEqual(limiter.reserve(request), { allowed: false, retryAtMs: 26 });
  time(24);
  assert.deepEqual(limiter.reserve(request), { allowed: false, retryAtMs: 26 });
  time(26);
  assert.equal(limiter.reserve(request).allowed, true);
});

test("refund clears refill progress only in the bucket it fills", () => {
  const account = { ...roomy, burst: 5, refillEveryMs: 5 };
  const fallback = { ...roomy, burst: 8, refillEveryMs: 10 };
  const { limiter, reserve, time } = setup({ account, fallback });
  const early = reserve(2);
  time(3);
  reserve(2).commit();

  time(16);
  assert.equal(early.refund(), true);
  assert.equal(limiter.inspect(target).account.tokens, 5);
  assert.equal(limiter.inspect(target).route.tokens, 7);
  time(17);
  reserve(1).commit();
  time(20);
  assert.equal(limiter.inspect(target).account.tokens, 4);
  assert.equal(limiter.inspect(target).route.tokens, 7);
  time(22);
  assert.equal(limiter.inspect(target).account.tokens, 5);
});

test("late guard settlement uses the admission's scopes and effective clock", async () => {
  const account = { ...roomy, windowMs: 20 };
  const limits = { ...roomy, windowMs: 40 };
  const { limiter, reserve, time } = setup({
    account,
    routes: { export: limits },
  });

  let finish!: (value: { status: number }) => void;
  const pending = new Promise<{ status: number }>((resolve) => {
    finish = resolve;
  });
  const result = runWithLimit(limiter, { ...target, units: 4 }, () => pending);
  time(10);
  reserve(3, { ...target, route: "other" }).commit();
  reserve(2).commit();
  time(22);
  const other = { ...target, route: "other" };
  const before = limiter.inspect(other);
  time(15);
  finish({ status: 500 });
  assert.deepEqual(await result, { allowed: true, value: { status: 500 } });

  const after = limiter.inspect(other);
  assert.equal(after.account.quota, account.quota - 5);
  assert.equal(after.account.tokens, Math.min(account.burst, before.account.tokens + 4));
  assert.deepEqual(after.route, before.route);
  assert.equal(limiter.inspect(target).route.quota, limits.quota - 2);

  const error = new Error("worker failed");
  const beforeRejection = limiter.inspect(target);
  await assert.rejects(runWithLimit(limiter, target, async () => {
    throw error;
  }), (caught) => caught === error);
  assert.deepEqual(limiter.inspect(target), beforeRejection);
});
