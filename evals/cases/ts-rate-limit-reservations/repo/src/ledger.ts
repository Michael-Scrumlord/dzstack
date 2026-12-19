import { Bucket } from "./bucket.ts";
import type { Limits, Remaining } from "./types.ts";
import { RollingWindow } from "./window.ts";

/** One scope's two independent constraints. */
export class Ledger {
  private readonly bucket: Bucket;
  private readonly window: RollingWindow;

  constructor(limits: Limits, now: number) {
    this.bucket = new Bucket(limits, now);
    this.window = new RollingWindow(limits);
  }

  private advance(now: number): void {
    this.bucket.advance(now);
    this.window.advance(now);
  }

  inspect(now: number): Remaining {
    this.advance(now);
    return { tokens: this.bucket.remaining(), quota: this.window.remaining() };
  }

  /** null denotes a request that exceeds the static policy. */
  take(units: number, now: number): number | null {
    this.advance(now);
    if (units > this.bucket.capacity || units > this.window.capacity) {
      return null;
    }
    if (units > this.bucket.remaining()) {
      return this.bucket.readyAt(units, now);
    }
    if (units > this.window.remaining()) {
      return this.window.readyAt(units, now);
    }
    this.bucket.take(units);
    this.window.charge(units, now);
    return now;
  }

  refund(units: number, now: number): void {
    this.bucket.credit(units, now);
    this.window.advance(now);
    this.window.release(units);
  }
}

/** Holds the account ledger plus the route groups encountered for one key. */
export class AccountLedgers {
  readonly ledger: Ledger;
  private readonly byRoute = new Map<Limits, Ledger>();

  constructor(limits: Limits, now: number) {
    this.ledger = new Ledger(limits, now);
  }

  route(limits: Limits, now: number): Ledger {
    let ledger = this.byRoute.get(limits);
    if (ledger === undefined) {
      ledger = new Ledger(limits, now);
      this.byRoute.set(limits, ledger);
    }
    return ledger;
  }
}
