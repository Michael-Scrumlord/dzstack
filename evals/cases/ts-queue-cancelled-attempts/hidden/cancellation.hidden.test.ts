import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { test } from 'node:test';
import { KeyedQueue } from '../src/keyed-queue.ts';

function hold(queue: KeyedQueue<string>, key: string) {
  const started = Promise.withResolvers<AbortSignal>();
  const worker = Promise.withResolvers<string>();
  const job = queue.enqueue(key, (signal) => {
    started.resolve(signal);
    return worker.promise;
  });
  return { job, started: started.promise, worker };
}

for (const outcome of ['success', 'failure']) {
  test(`capacity: cancel holds the slot until late ${outcome}`, async () => {
    const queue = new KeyedQueue<string>({ concurrency: 2 });
    const canceled = hold(queue, 'acme');
    const neighbor = hold(queue, 'birch');
    const [signal, neighborSignal] = await Promise.all([canceled.started, neighbor.started]);

    const replacement = hold(queue, 'cedar');
    let replacementStarted = false;
    void replacement.started.then(() => { replacementStarted = true; });

    const rejected = assert.rejects(canceled.job.result, { name: 'AbortError' });
    assert.equal(canceled.job.cancel(), true);
    assert.equal(signal.aborted, true);
    assert.equal(neighborSignal.aborted, false);
    await rejected;
    await nextTurn();
    assert.equal(replacementStarted, false, 'the canceled worker still occupies a slot');

    neighbor.worker.resolve('birch complete');
    assert.equal(await neighbor.job.result, 'birch complete');
    await replacement.started;

    const last = hold(queue, 'dogwood');
    let lastStarted = false;
    void last.started.then(() => { lastStarted = true; });
    await nextTurn();
    assert.equal(lastStarted, false, 'the canceled attempt and the replacement fill both slots');

    if (outcome === 'success') {
      canceled.worker.resolve('late success');
    } else {
      canceled.worker.reject(new Error('late failure'));
    }
    await last.started;
    await assert.rejects(canceled.job.result, { name: 'AbortError' });
    replacement.worker.resolve('cedar complete');
    last.worker.resolve('dogwood complete');
    await Promise.all([replacement.job.result, last.job.result, queue.whenIdle()]);
  });
}

test('lane: a late failure releases the lane without scheduling a retry', async () => {
  const scheduledDelays: number[] = [];
  const queue = new KeyedQueue<string>({
    concurrency: 2,
    clock: {
      after(delayMs) {
        scheduledDelays.push(delayMs);
        return () => {};
      },
    },
  });
  const entered = Promise.withResolvers<void>();
  const worker = Promise.withResolvers<string>();
  let attempts = 0;
  const first = queue.enqueue('acme', () => {
    attempts++;
    entered.resolve();
    return worker.promise;
  }, { retries: 2, retryDelayMs: 20 });
  await entered.promise;

  const second = hold(queue, 'acme');
  const third = hold(queue, 'acme');
  const followers: string[] = [];
  void second.started.then(() => { followers.push('second'); });
  void third.started.then(() => { followers.push('third'); });

  const rejected = assert.rejects(first.result, { name: 'AbortError' });
  assert.equal(first.cancel(), true);
  assert.equal(first.cancel(), false);
  await rejected;

  const independent = queue.enqueue('birch', () => 'independent result');
  assert.equal(await independent.result, 'independent result');
  await nextTurn();
  assert.deepEqual(followers, [], 'both followers wait while the first attempt unwinds');

  worker.reject(new Error('staging cleanup failed'));
  await nextTurn();
  assert.deepEqual(scheduledDelays, []);
  await second.started;
  await nextTurn();
  assert.deepEqual(followers, ['second']);
  assert.equal(attempts, 1);
  await assert.rejects(first.result, { name: 'AbortError' });

  second.worker.resolve('second result');
  assert.equal(await second.job.result, 'second result');
  await third.started;
  third.worker.resolve('third result');
  assert.equal(await third.job.result, 'third result');
  await queue.whenIdle();
  assert.deepEqual(followers, ['second', 'third']);
  assert.deepEqual(scheduledDelays, []);
});

test('idle: callers before and after cancellation wait for the canceled attempt', async () => {
  const queue = new KeyedQueue<string>({ concurrency: 1 });
  const active = hold(queue, 'acme');
  await active.started;

  let beforeResolved = false;
  let afterResolved = false;
  const before = queue.whenIdle().then(() => { beforeResolved = true; });
  const rejected = assert.rejects(active.job.result, { name: 'AbortError' });
  assert.equal(active.job.cancel(), true);
  const after = queue.whenIdle().then(() => { afterResolved = true; });
  await rejected;
  await nextTurn();
  assert.equal(beforeResolved, false);
  assert.equal(afterResolved, false);

  active.worker.resolve('finished cleaning up');
  await Promise.all([before, after]);
  await queue.whenIdle();
  assert.equal(active.job.cancel(), false);
});

test('idle: draining waits through the handoff to a queued worker', async () => {
  const queue = new KeyedQueue<string>({ concurrency: 1 });
  const active = hold(queue, 'acme');
  await active.started;
  const follower = hold(queue, 'acme');
  let idle = false;
  const drained = queue.whenIdle().then(() => { idle = true; });

  const rejected = assert.rejects(active.job.result, { name: 'AbortError' });
  assert.equal(active.job.cancel(), true);
  await rejected;
  active.worker.reject(new Error('aborted while cleaning up'));

  await follower.started;
  await nextTurn();
  assert.equal(idle, false);
  follower.worker.resolve('follower complete');
  assert.equal(await follower.job.result, 'follower complete');
  await drained;
});
