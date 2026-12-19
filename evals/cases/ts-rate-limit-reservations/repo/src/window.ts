import type { Limits } from "./types.ts";

interface Entry {
  readonly at: number;
  units: number;
}

/**
 * Lazy eviction keeps reads proportional to charges that actually expire.
 * Entries are appended in clock order, including ties.
 */
export class RollingWindow {
  readonly capacity: number;
  private readonly duration: number;
  private entries: Entry[] = [];
  private head = 0;
  private used = 0;

  constructor(limits: Limits) {
    this.capacity = limits.quota;
    this.duration = limits.windowMs;
  }

  advance(now: number): void {
    const cutoff = now - this.duration;
    while (this.head < this.entries.length) {
      const entry = this.entries[this.head];
      if (entry.at > cutoff) {
        break;
      }
      this.used -= entry.units;
      this.head++;
    }
    if (this.head >= 32 && this.head * 2 >= this.entries.length) {
      this.entries = this.entries.slice(this.head);
      this.head = 0;
    }
  }

  remaining(): number {
    return this.capacity - this.used;
  }

  charge(units: number, now: number): void {
    this.entries.push({ at: now, units });
    this.used += units;
  }

  release(units: number): void {
    // Return units to this scope's active usage.
    for (let index = this.entries.length - 1; index >= this.head; index--) {
      const entry = this.entries[index];
      const released = Math.min(units, entry.units);
      entry.units -= released;
      this.used -= released;
      units -= released;
      if (units === 0) {
        return;
      }
    }
  }

  /**
   * Earliest instant the quota alone could cover the debit, after advance.
   * The caller handles charges that exceed capacity.
   */
  readyAt(units: number, now: number): number {
    if (units <= this.remaining()) {
      return now;
    }
    return this.entries[this.head].at + this.duration;
  }
}
