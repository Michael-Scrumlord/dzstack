import type { CacheWork } from './types.ts';

interface Resident<T> {
  readonly value: T;
  readonly deadline: number;
  lastUsed: number;
}

export class Residents<T> {
  private readonly entries = new Map<string, Resident<T>>();
  private sequence = 0;
  private readonly capacity: number;
  private readonly onCacheWork?: (kind: CacheWork) => void;

  constructor(capacity: number, onCacheWork?: (kind: CacheWork) => void) {
    this.capacity = capacity;
    this.onCacheWork = onCacheWork;
  }

  get(key: string, now: number): T | undefined {
    const entry = this.entries.get(key);
    if (entry === undefined) {
      return undefined;
    }
    if (this.expired(entry, now)) {
      this.entries.delete(key);
      return undefined;
    }
    entry.lastUsed = ++this.sequence;
    return entry.value;
  }

  write(key: string, value: T, now: number, ttlMs: number): void {
    if (ttlMs === 0 || this.capacity === 0) {
      this.entries.delete(key);
      return;
    }
    this.expire(now);
    this.entries.set(key, {
      value,
      deadline: now + ttlMs,
      lastUsed: ++this.sequence,
    });

    if (this.entries.size > this.capacity) {
      this.evictOldest();
    }
  }

  delete(key: string): void {
    this.entries.delete(key);
  }

  clear(): void {
    this.entries.clear();
    this.sequence = 0;
  }

  size(now: number): number {
    this.expire(now);
    return this.entries.size;
  }

  private expired(entry: Resident<T>, now: number): boolean {
    this.onCacheWork?.('expiry');
    return entry.deadline <= now;
  }

  private expire(now: number): void {
    for (const [key, entry] of this.entries) {
      if (this.expired(entry, now)) {
        this.entries.delete(key);
      }
    }
  }

  private evictOldest(): void {
    let oldest: string | undefined;
    let earliestUse = Infinity;
    for (const [key, entry] of this.entries) {
      this.onCacheWork?.('eviction');
      if (entry.lastUsed < earliestUse) {
        earliestUse = entry.lastUsed;
        oldest = key;
      }
    }
    if (oldest !== undefined) {
      this.entries.delete(oldest);
    }
  }
}
