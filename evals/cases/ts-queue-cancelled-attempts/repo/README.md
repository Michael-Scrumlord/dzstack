# Import queue

The queue runs asynchronous imports for several customers in one process.
Use the customer ID as the key so two imports for one customer never write to
the same staging area at the same time.

```ts
import { KeyedQueue } from './src/keyed-queue.ts';

const queue = new KeyedQueue<number>({ concurrency: 3 });
const job = queue.enqueue('customer-12', async (signal) => {
  signal.throwIfAborted();
  return 42;
}, { retries: 2, retryDelayMs: 50 });
const rowsImported = await job.result;
await queue.whenIdle();
```

## Scheduling and retries

- `concurrency` is a positive integer and limits active worker attempts across
  all keys. Each key has its own FIFO lane. Queued jobs on one key wait for the
  jobs ahead of them, including while a job is backing off before a retry.
- An eligible job is dispatched as soon as its lane and a worker slot are
  available. Dispatch happens asynchronously and does not depend on a timer.
  There is no ordering guarantee between different keys.
- `enqueue(key, worker, options?)` returns a handle with `result` and
  `cancel()`. The worker receives an `AbortSignal`. Its returned value or final
  error settles `result`, unless the job was canceled first.
- `retries` is the number of additional attempts and defaults to zero.
  `retryDelayMs` is the fixed delay before each retry and defaults to zero.
  Both are non-negative integers. Backoff holds the head of the key's lane
  and releases the worker slot, so another key can use it.
- To control retries in tests, pass a `clock` to the constructor. Its
  `after(delayMs, callback)` method schedules the callback for later and
  returns a function that cancels the scheduled callback.

## Cancellation and draining

- `cancel()` returns true when it cancels the job and false on subsequent
  calls or after the job has completed. A successful cancellation rejects
  `result` with an error named `AbortError` without waiting for any cleanup.
- Canceling a waiting job removes it from its lane. Canceling during backoff
  also clears the retry timer. In either case the canceled job will not run
  again and its removal does not hold up jobs after it.
- Canceling a running job aborts the worker's signal before `cancel()` returns.
  The attempt still holds its worker slot and lane until the worker settles.
  A worker may ignore the signal or clean up before settling. Late success and
  late failure both release the slot and lane, and neither retries the job
  or changes its canceled result. Work on other keys can use any free slots.
- `whenIdle()` resolves when there are no queued jobs, retries in backoff,
  or active attempts, including attempts still unwinding after cancellation.
  This also applies to callers already waiting when a job is canceled.

## Tests

With Node.js 24, run `node --test` from this directory. No install is needed.
