import { systemClock, type RetryClock } from './clock.ts';

export interface QueueOptions {
  concurrency: number;
  clock?: RetryClock;
}

export interface JobOptions {
  retries?: number;
  retryDelayMs?: number;
}

export interface JobHandle<T> {
  result: Promise<T>;
  cancel(): boolean;
}

type Worker<T> = (signal: AbortSignal) => T | PromiseLike<T>;

interface Job<T> {
  key: string;
  worker: Worker<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
  retriesLeft: number;
  retryDelayMs: number;
  state: 'waiting' | 'running' | 'backoff' | 'settled';
  controller?: AbortController;
  cancelRetry?: () => void;
}

type Outcome<T> = { ok: true; value: T } | { ok: false; error: unknown };

export class KeyedQueue<T> {
  #concurrency: number;
  #clock: RetryClock;
  #lanes = new Map<string, Job<T>[]>();
  #running = new Set<Job<T>>();
  #idleWaiters: Array<() => void> = [];
  #pumpScheduled = false;

  constructor({ concurrency, clock = systemClock }: QueueOptions) {
    if (!Number.isInteger(concurrency) || concurrency < 1) {
      throw new RangeError('concurrency must be a positive integer');
    }
    this.#concurrency = concurrency;
    this.#clock = clock;
  }

  enqueue(
    key: string,
    worker: Worker<T>,
    { retries = 0, retryDelayMs = 0 }: JobOptions = {},
  ): JobHandle<T> {
    if (!Number.isInteger(retries) || retries < 0) {
      throw new RangeError('retries must be a non-negative integer');
    }
    if (!Number.isInteger(retryDelayMs) || retryDelayMs < 0) {
      throw new RangeError('retryDelayMs must be a non-negative integer');
    }

    const { promise: result, resolve, reject } = Promise.withResolvers<T>();
    const job: Job<T> = {
      key,
      worker,
      resolve,
      reject,
      retriesLeft: retries,
      retryDelayMs,
      state: 'waiting',
    };

    const lane = this.#lanes.get(key);
    if (lane) {
      lane.push(job);
    } else {
      this.#lanes.set(key, [job]);
    }
    this.#schedulePump();
    return { result, cancel: () => this.#cancel(job) };
  }

  whenIdle(): Promise<void> {
    if (this.#lanes.size === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => this.#idleWaiters.push(resolve));
  }

  #schedulePump(): void {
    if (this.#pumpScheduled) return;
    this.#pumpScheduled = true;
    queueMicrotask(() => {
      this.#pumpScheduled = false;
      this.#pump();
    });
  }

  #pump(): void {
    for (const [job] of this.#lanes.values()) {
      if (this.#running.size === this.#concurrency) break;
      if (job.state !== 'waiting') continue;

      const controller = new AbortController();
      job.controller = controller;
      job.state = 'running';
      this.#running.add(job);
      void this.#runAttempt(job, controller.signal);
    }
  }

  async #runAttempt(job: Job<T>, signal: AbortSignal): Promise<void> {
    let outcome: Outcome<T>;
    try {
      outcome = { ok: true, value: await job.worker(signal) };
    } catch (error) {
      outcome = { ok: false, error };
    }
    this.#finishAttempt(job, outcome);
  }

  #finishAttempt(job: Job<T>, outcome: Outcome<T>): void {
    if (job.state !== 'running') return;
    this.#running.delete(job);
    job.controller = undefined;

    if (outcome.ok) {
      this.#retire(job);
      job.resolve(outcome.value);
    } else if (job.retriesLeft > 0) {
      job.retriesLeft -= 1;
      job.state = 'backoff';
      job.cancelRetry = this.#clock.after(job.retryDelayMs, () => {
        job.cancelRetry = undefined;
        job.state = 'waiting';
        this.#schedulePump();
      });
      this.#schedulePump();
    } else {
      this.#retire(job);
      job.reject(outcome.error);
    }
  }

  #cancel(job: Job<T>): boolean {
    if (job.state === 'settled') return false;

    const error = new DOMException('Import canceled', 'AbortError');
    job.cancelRetry?.();
    this.#retire(job);
    job.controller?.abort(error);
    job.reject(error);
    return true;
  }

  #retire(job: Job<T>): void {
    job.state = 'settled';
    this.#running.delete(job);

    const lane = this.#lanes.get(job.key)!;
    lane.splice(lane.indexOf(job), 1);
    if (lane.length === 0) this.#lanes.delete(job.key);

    if (this.#lanes.size === 0) {
      for (const resolve of this.#idleWaiters.splice(0)) resolve();
    }
    this.#schedulePump();
  }
}
