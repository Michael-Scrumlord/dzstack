import { LimiterClock } from "./clock.ts";
import { AccountLedgers, Ledger } from "./ledger.ts";
import { PolicyTable, readUnits, validateKey } from "./policy.ts";
import type {
  Availability,
  Clock,
  Decision,
  PolicyConfig,
  Request,
  Reservation,
  RouteKey,
} from "./types.ts";

export class RateLimiter {
  private readonly clock: LimiterClock;
  private readonly policy: PolicyTable;
  private readonly accounts = new Map<string, AccountLedgers>();

  constructor(config: PolicyConfig, clock: Clock) {
    this.policy = new PolicyTable(config);
    this.clock = new LimiterClock(clock);
  }

  reserve(request: Request): Decision {
    validateKey(request);
    const units = readUnits(request);
    const now = this.clock.sample();
    const [account, route] = this.ledgers(request, now);

    const accountReady = account.take(units, now);
    if (accountReady !== now) {
      return { allowed: false, retryAtMs: accountReady };
    }

    const routeReady = route.take(units, now);
    if (routeReady !== now) {
      return { allowed: false, retryAtMs: routeReady };
    }

    return {
      allowed: true,
      reservation: this.receipt(account, route, units),
    };
  }

  inspect(request: RouteKey): Availability {
    validateKey(request);
    const now = this.clock.sample();
    const [account, route] = this.ledgers(request, now);
    return { account: account.inspect(now), route: route.inspect(now) };
  }

  private ledgers(request: RouteKey, now: number): [Ledger, Ledger] {
    let state = this.accounts.get(request.key);
    if (state === undefined) {
      state = new AccountLedgers(this.policy.account, now);
      this.accounts.set(request.key, state);
    }
    return [state.ledger, state.route(this.policy.forRoute(request.route), now)];
  }

  private receipt(account: Ledger, route: Ledger, units: number): Reservation {
    let settled = false;
    return {
      commit: () => {
        if (settled) {
          return false;
        }
        settled = true;
        return true;
      },
      refund: () => {
        if (settled) {
          return false;
        }
        const now = this.clock.sample();
        account.refund(units, now);
        route.refund(units, now);
        settled = true;
        return true;
      },
    };
  }
}
