import type { RateLimiter } from "./limiter.ts";
import type { GuardResult, Request, StatusResult } from "./types.ts";

/**
 * Bracket an API handler with a reservation. The handler owns the response
 * object and the guard owns settlement, so it can also handle rejected
 * promises without exposing reservation bookkeeping to endpoint code.
 */
export async function runWithLimit<T extends StatusResult>(
  limiter: RateLimiter,
  request: Request,
  handler: () => T | Promise<T>,
): Promise<GuardResult<T>> {
  const decision = limiter.reserve(request);
  if (!decision.allowed) {
    return decision;
  }

  const { reservation } = decision;
  let value: T;
  try {
    value = await handler();
  } catch (error) {
    reservation.refund();
    throw error;
  }

  if (value.status >= 500 && value.status <= 599) {
    reservation.refund();
  } else {
    reservation.commit();
  }
  return { allowed: true, value };
}
