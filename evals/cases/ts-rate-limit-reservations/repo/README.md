# Turngate

Turngate is an in-memory admission controller for a single API worker. A request
reserves units against the caller's account policy and a route policy. Each
policy combines a short-term token bucket with a rolling usage quota. The library
does not queue requests or share state across processes.

Use Node 24 or newer. There are no dependencies. Run `node --test` from this
directory.

## Configuration and API

Import `RateLimiter` and `runWithLimit` from `src/index.ts`.

```ts
import { RateLimiter, runWithLimit } from "./src/index.ts";

const limiter = new RateLimiter({
  account: { burst: 40, refillEveryMs: 100, quota: 200, windowMs: 60_000 },
  routes: {
    export: { burst: 10, refillEveryMs: 500, quota: 30, windowMs: 60_000 },
  },
  fallback: { burst: 20, refillEveryMs: 100, quota: 100, windowMs: 60_000 },
}, Date.now);

const response = await runWithLimit(
  limiter,
  { key: "acct-east", route: "export", units: 5 },
  async () => ({ status: 202, job: "queued" }),
);
```

The constructor takes the configuration and a synchronous clock returning integer
milliseconds. Supported clock values are between 0 and 8,000,000,000,000,000
inclusive. The limiter uses a shared high-water mark if that clock moves
backward. There are no timers. Each operation uses a single effective time
for all its accounting. Limits are positive integers. The supported maximum
is 1,000,000 for `burst` and `quota` and 1,000,000,000 for intervals and windows.
The limiter snapshots the configuration during construction.

- `reserve({ key, route, units? })` takes a nonempty account key and route name.
  Units are a positive safe integer and default to one. It returns
  `{ allowed: true, reservation }` or `{ allowed: false, retryAtMs }`.
- `inspect({ key, route })` returns `{ account: { tokens, quota }, route: {
  tokens, quota } }` at the current effective time. Both fields are remaining
  units. This can advance clocks and expire usage, but spends nothing.
- The granted reservation has `commit()` and `refund()` methods. The first
  settlement returns `true`. All subsequent settlements return `false`.
  Callers can leave an unsettled reservation open while work is in flight.
- `runWithLimit(limiter, request, handler)` returns a denial unchanged without
  calling the handler, or returns `{ allowed: true, value }` with the handler
  result. It accepts synchronous and async handlers returning an object with a
  numeric `status`. It refunds on 500 through 599 inclusive, and on a thrown
  error or rejected promise (which it propagates). It commits in every other
  case.

Each account key has its own account policy state. Requests for that key share
this state across routes. Each configured route has separate state per account
key. All unconfigured route names within an account use the same fallback
state. They do not share state with any configured route.

## Burst and rolling quota

Buckets start full. While a bucket is below capacity, it earns one token for
each complete `refillEveryMs` interval. Observing a partial interval does not
erase progress. Once the bucket reaches capacity, extra elapsed time accumulates
no credit. A debit from a full bucket starts the next refill interval at the
debit time. Debits while a bucket is already below capacity preserve its refill
schedule.

A successful reservation also uses the same number of units from each rolling
quota. Each charge counts at its reservation timestamp, including while the
reservation is in flight. A charge at time `t` stops counting at exactly
`t + windowMs` in that scope. Each scope has its own window. Several charges can
expire at the same timestamp, and charges at different timestamps can carry
different weights. There's no calendar boundary.

## Admission and retries

Admission is all-or-nothing across both buckets and both rolling quotas.
Rejected requests spend no units anywhere and leave no refundable hold. If
the requested units exceed any applicable burst or quota capacity, the result
has `retryAtMs: null`. Otherwise the retry timestamp is the earliest absolute
millisecond when the very same request could pass all four limits, assuming
no further reservations or refunds and a clock that reaches that time. This
can require multiple token refills or the expiry of multiple charges across the
two scopes. A denial itself doesn't change that time.

## Settlement

Committing keeps the original charges and does no new accounting. Refunding
credits the reservation's units to its own two token buckets at settlement
time, after applying refill through that time and capped at each burst. It does
not replay the earlier timeline. A refund that fills a bucket discards any
partial refill progress, just like reaching capacity from ordinary refills.
A refund that leaves a bucket below capacity preserves the pending refill.

For rolling quotas, a refund cancels only the original reservation's charge
in each scope where it is still active. If that charge has already expired,
that scope's quota does not change. The account and route charges can expire
at different times. Expiry never makes another request's charge refundable,
and it does not prevent the token credit. These rules also apply to late errors
handled by `runWithLimit`.

The framework-neutral sample in `examples/report-api.ts` shows a worker
combining a shared account budget with a weighted export route and converting
absolute retry times to an HTTP Retry-After header.
