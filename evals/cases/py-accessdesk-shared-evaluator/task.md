I'm about to add another caller to AccessDesk, and I keep finding the same
policy logic in the single-resource check, the explanation, and the batch
filter. Could you pull the rule matching and winner selection into one shared
evaluation path that all three use? It's fine for the callers to do their own
caching, formatting, and batch preparation. I'd like to be able to change a
matching or precedence rule in one place next time.

This is a refactor. Please keep the public API and the decisions described in
the README, including which rule an explanation picks and what it reports for
rules reached more than once. The batch results and the cache and reload
behavior are part of that contract too. Please keep the list fast path for
large listings and leave explanation objects off the boolean paths. See the
README's work-per-request notes for how the batch is used.

Run the project tests with `python3 -m pytest`.
