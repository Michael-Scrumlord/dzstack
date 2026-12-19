import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { test } from 'node:test';
import { KeyedQueue } from '../src/keyed-queue.ts';

test('limits workers and processes each key in submission order', async () => {
  const queue = new KeyedQueue<string>({ concurrency: 2 });
  const firstGate = Promise.withResolvers<string>();
  const otherGate = Promise.withResolvers<string>();
  const started: string[] = [];
  const first = queue.enqueue('acme', () => {
    started.push('acme first');
    return firstGate.promise;
  });
  const second = queue.enqueue('acme', () => {
    started.push('acme second');
    return 'updated';
  });
  const other = queue.enqueue('birch', () => {
    started.push('birch');
    return otherGate.promise;
  });

  await nextTurn();
  assert.deepEqual(new Set(started), new Set(['acme first', 'birch']));
  firstGate.resolve('imported');
  assert.equal(await first.result, 'imported');
  assert.equal(await second.result, 'updated');
  assert.ok(started.indexOf('acme first') < started.indexOf('acme second'));
  otherGate.resolve('copied');
  assert.equal(await other.result, 'copied');
  await queue.whenIdle();
});

test('a retry waits for its timer, keeping its lane and freeing its slot', async () => {
  const timers = new Map<() => void, number>();
  const queue = new KeyedQueue<number>({
    concurrency: 1,
    clock: {
      after(delayMs, callback) {
        timers.set(callback, delayMs);
        return () => { timers.delete(callback); };
      },
    },
  });
  const started: string[] = [];
  let attempts = 0;
  const first = queue.enqueue('acme', () => {
    started.push('acme first');
    if (++attempts === 1) throw new Error('temporary import failure');
    return 10;
  }, { retries: 1, retryDelayMs: 25 });
  const second = queue.enqueue('acme', () => {
    started.push('acme second');
    return 20;
  });
  await nextTurn();
  assert.deepEqual(started, ['acme first']);
  assert.deepEqual([...timers.values()], [25]);

  const other = queue.enqueue('birch', () => {
    started.push('birch');
    return 30;
  });

  assert.equal(await other.result, 30);
  assert.deepEqual(started, ['acme first', 'birch']);
  let idle = false;
  const drained = queue.whenIdle().then(() => { idle = true; });
  await nextTurn();
  assert.equal(idle, false);
  const [retry] = timers.keys();
  timers.delete(retry);
  retry();
  assert.equal(await first.result, 10);
  assert.equal(await second.result, 20);
  await drained;
  assert.deepEqual(started, ['acme first', 'birch', 'acme first', 'acme second']);
});

test('canceling a waiting job frees its place without running it', async () => {
  const queue = new KeyedQueue<number>({ concurrency: 1 });
  const gate = Promise.withResolvers<number>();
  const first = queue.enqueue('acme', () => gate.promise);
  let ran = false;
  const waiting = queue.enqueue('acme', () => {
    ran = true;
    return 2;
  });
  const follower = queue.enqueue('acme', () => 3);

  const canceled = assert.rejects(waiting.result, { name: 'AbortError' });
  assert.equal(waiting.cancel(), true);
  assert.equal(waiting.cancel(), false);
  await canceled;
  gate.resolve(1);
  assert.equal(await first.result, 1);
  assert.equal(await follower.result, 3);
  assert.equal(ran, false);
  assert.equal(first.cancel(), false);
});

test('canceling a retry in backoff clears the timer and frees the lane', async () => {
  const timers = new Set<() => void>();
  const queue = new KeyedQueue<number>({
    concurrency: 1,
    clock: {
      after(_delay, callback) {
        timers.add(callback);
        return () => { timers.delete(callback); };
      },
    },
  });
  const failure = new Error('could not read the file');
  let attempts = 0;
  const first = queue.enqueue('acme', () => {
    attempts++;
    throw failure;
  }, { retries: 2 });
  const follower = queue.enqueue('acme', () => 10);

  await nextTurn();
  assert.equal(timers.size, 1);
  const canceled = assert.rejects(first.result, { name: 'AbortError' });
  assert.equal(first.cancel(), true);
  await canceled;
  assert.equal(await follower.result, 10);
  await queue.whenIdle();
  assert.equal(attempts, 1);
  assert.equal(timers.size, 0);
});

test('the last failed attempt rejects with the worker error', async () => {
  const queue = new KeyedQueue<number>({ concurrency: 1 });
  const failure = new Error('invalid import file');
  const job = queue.enqueue('acme', async () => { throw failure; });

  await assert.rejects(job.result, (error) => error === failure);
  await queue.whenIdle();
  assert.equal(job.cancel(), false);
});
