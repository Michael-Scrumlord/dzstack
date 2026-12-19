import type { Limits } from "./types.ts";

/**
 * A whole-token bucket. The ledger advances it with the operation's clock
 * sample before reading or debiting it.
 */
export class Bucket {
  readonly capacity: number;
  private readonly refillEveryMs: number;
  private tokens: number;
  private lastRefillMs: number;

  constructor(limits: Limits, now: number) {
    this.capacity = limits.burst;
    this.refillEveryMs = limits.refillEveryMs;
    this.tokens = this.capacity;
    this.lastRefillMs = now;
  }

  advance(now: number): void {
    const elapsed = now - this.lastRefillMs;
    const minted = Math.floor(elapsed / this.refillEveryMs);
    if (minted === 0) {
      return;
    }
    this.tokens = Math.min(this.capacity, this.tokens + minted);
    this.lastRefillMs = now;
  }

  remaining(): number {
    return this.tokens;
  }

  take(units: number): void {
    this.tokens -= units;
  }

  credit(units: number, now: number): void {
    this.advance(now);
    this.tokens = Math.min(this.capacity, this.tokens + units);
  }

  /**
   * Earliest instant the bucket alone could cover the debit, after advance.
   * The caller handles charges that exceed capacity.
   */
  readyAt(units: number, now: number): number {
    if (units <= this.tokens) {
      return now;
    }
    return this.lastRefillMs + this.refillEveryMs;
  }
}
