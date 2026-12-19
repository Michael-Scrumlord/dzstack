import assert from "node:assert/strict";
import test from "node:test";
import { RateLimiter, runWithLimit } from "../src/index.ts";

const request = { key: "west", route: "search" };

function setup() {
  const limits = { burst: 2, refillEveryMs: 10, quota: 8, windowMs: 100 };
  return new RateLimiter({ account: limits, routes: {}, fallback: limits }, () => 0);
}

test("guards preserve the handler value and commit ordinary responses", async () => {
  const limiter = setup();
  const value = { status: 404, body: { code: "missing" } };
  const result = await runWithLimit(limiter, request, async () => value);
  assert.deepEqual(result, { allowed: true, value });
  assert.equal(limiter.inspect(request).account.quota, 7);
});

test("an unavailable handler is skipped", async () => {
  const limiter = setup();
  assert.ok(limiter.reserve({ ...request, units: 2 }).allowed);
  let called = false;
  const result = await runWithLimit(limiter, request, () => {
    called = true;
    return { status: 200 };
  });
  assert.equal(called, false);
  assert.deepEqual(result, { allowed: false, retryAtMs: 10 });
});

test("a 503 returns its response and releases the reservation", async () => {
  const limiter = setup();
  const before = limiter.inspect(request);
  const value = { status: 503 };
  assert.deepEqual(await runWithLimit(limiter, request, () => value), {
    allowed: true,
    value,
  });
  assert.deepEqual(limiter.inspect(request), before);
});

test("a handler exception is propagated and releases the reservation", async () => {
  const limiter = setup();
  const before = limiter.inspect(request);
  const error = new Error("backend disconnected");
  await assert.rejects(runWithLimit(limiter, request, () => {
    throw error;
  }), (caught) => caught === error);
  assert.deepEqual(limiter.inspect(request), before);
});
