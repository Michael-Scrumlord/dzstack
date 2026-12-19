import type { Clock } from "./types.ts";

const MAX_CLOCK_MS = 8_000_000_000_000_000;

/**
 * All policies in a limiter share this high-water mark. Sampling independently
 * in two scopes would admit requests against inconsistent snapshots.
 */
export class LimiterClock {
  private latest = 0;
  private readonly read: Clock;

  constructor(read: Clock) {
    if (typeof read !== "function") {
      throw new TypeError("clock must be a function");
    }
    this.read = read;
  }

  sample(): number {
    const value = this.read();
    if (!Number.isSafeInteger(value) || value < 0 || value > MAX_CLOCK_MS) {
      throw new RangeError("clock must return a supported millisecond timestamp");
    }
    this.latest = Math.max(this.latest, value);
    return this.latest;
  }
}
