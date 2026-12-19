We're seeing the limiter throttle accounts that still have room, and sometimes
let through a burst we expected it to stop. It shows up when an account mixes
routes with different limits, especially if an expensive request fails after
other requests have already gone through. The retry timestamp can also send a
caller back while one of their limits still blocks them.

Could you fix the accounting so the account and route limits work together as
described in the README? A rejection shouldn't spend anything, a late refund
should give back what that request is still entitled to, and the retry timestamp
should work for the whole original request. Please keep the current public API
and the guard working. You can run the suite with `node --test` from the repo root.
