# Waypoint directory

Waypoint is the read-through directory used by a route planner to translate
short references into labels and regions. The planner hands it a loader so
that a call can use the same code against the upstream service or a fixture.

Run `node --test` from this directory with Node 24 or later. There are no
dependencies to install.

```ts
import { WaypointDirectory } from './src/index.ts';

const directory = new WaypointDirectory({
  defaultArea: 'north',
  areaAliases: { n: 'north' },
  capacity: 512,
  foundTtlMs: 30_000,
  missingTtlMs: 5_000,
  load: async (keys) => keys
    .filter((key) => key === 'north:depot')
    .map((key) => ({ key, waypoint: { label: 'Depot', region: 'North' } })),
});

const results = await directory.lookupMany(['Depot', 'N:DEPOT', 'unknown']);
```

## References and results

A reference is either `code` in the default area or `area:code`, separated
by the first literal ASCII colon. Trim each component and fold it with NFKC
and lowercase by default. The optional `fold` replaces the default folding
function. It is a pure function of a trimmed component, so callers can use it
as a normalization work counter. Folding always happens after splitting.
Areas match `[a-z0-9][a-z0-9-]*` and codes match
`[a-z0-9][a-z0-9._-]*` after folding. Area aliases and their targets are
folded and resolved one hop, including for the default area. Duplicate folded
alias names are invalid. Alias configuration belongs to the directory that
was constructed with it.

`lookupMany(references)` returns one `{ requested, key, waypoint }` per
input position, with the original spelling, canonical `area:code` key, and
waypoint or `null`. Different spellings, exact repeats and aliases can all
produce the same key. Duplicate positions still get their own results. An
empty batch resolves to an empty array. An invalid reference rejects the
entire batch before touching recency or starting a load. `lookup(reference)`
gives the single corresponding result.

## Loading and invalidation

An invocation calls the loader at most once, with its new misses in the order
their canonical keys first appeared. Cache hits and keys that already have
joinable loads are omitted. New pending keys are registered and the loader
is called before the lookup yields. Concurrent calls join outstanding loads
by canonical key, even if their spellings or batches differ.

The loader returns rows in any order. An omitted key is a miss. Each row must
have an asked-for key, a waypoint with string `label` and `region`, and
optionally a nonnegative safe integer `ttlMs`. A duplicate row or any invalid
row rejects the entire load, with no partial cache writes. Loader failures
also reject callers waiting on that load. Failed keys can be retried, while
unrelated resident entries and other successful loads remain usable.

`invalidate(reference)` removes the canonical resident and detaches any
pending load for that key. `clear()` does this for all keys. Already waiting
callers still see their old load's result or failure. New callers can start
fresh immediately, and completing the old load must neither refill the cache
nor clear pending work that replaced it. Other keys from a partly invalidated
batch finish normally.

## Capacity and expiry

The cache holds at most `capacity` canonical keys. Both found and missing
waypoints use slots. At each batch lookup, resident hit decisions use one
clock sample. Hits promote in first canonical occurrence order, including
cached misses, and do not extend the deadline. Successful loads write
in the order the keys were sent, using one clock sample after the backend
response has been validated. Each written value becomes most recently used.

Entries expire when `now() >= writeTime + ttlMs`. Found rows can override
`foundTtlMs` with their own `ttlMs`. Absent keys use `missingTtlMs`.
A TTL of zero skips residency for that result. Capacity zero also skips
residency and still allows pending loads to be joined. Capacity and TTL
settings are nonnegative safe integers. The injectable `now` is a
nondecreasing integer clock in milliseconds.

A cache write must make expired slots available before evicting any live key.
An expired entry may be more recently used than a live one. If a live key
must go, the cache evicts its least recently used key. No timer is needed.
`state()` is a synchronous snapshot of the live resident count and joinable
in-flight canonical key count. It leaves recency unchanged.

## Maintenance diagnostics

The optional `onCacheWork(kind)` callback reports individual maintenance
visits. Report `'expiry'` when examining a resident or deadline index record
to check or order deadlines, including checks for obsolete index records.
Also report visits when draining expired residents via an index that already
knows they are due. Report `'eviction'` when examining a resident
or index record to choose a capacity victim. An index that directly returns
the victim still reports that visit. A visit that discovers and removes an
entry is a single visit. If a comparison examines two resident records, each
counts as a visit. Direct value reads and recency promotions themselves do
not count as maintenance visits. The callback is observational and should
not throw or call back into the directory. Counts vary with the workload
and index implementation.
