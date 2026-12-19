Our import queue sometimes starts a second import for the same customer after I
cancel the first one. The first worker gets the abort signal, but it can still be
closing a file or finishing a request when the next worker starts. I've also
seen extra workers start across customers and our shutdown code report that the
queue is idle while a canceled worker is still cleaning up.

Can you fix cancellation so callers still get an AbortError right away, while the
worker keeps its customer lane and concurrency slot until its promise settles?
A late success or failure should just free those positions. In particular, a
late failure should never schedule a retry. Please keep cancellation of waiting
jobs and jobs in retry backoff working as before, and add a regression test. Run
the suite with `node --test`.
