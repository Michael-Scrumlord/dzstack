# Revision Feed

Revision Feed compacts a stream of updates from a catalog export. Exports can
repeat a key and can deliver revisions out of order, so a replay should use the
winning record for each key.

## Python API

```python
from revision_feed import Record, compact

records = iter([
    Record("desk", 1, "Oak desk"),
    Record("lamp", 3, "Reading lamp"),
    Record("desk", 4, None),
    Record("desk", 2, "Pine desk"),
])
assert compact(records) == [
    Record("desk", 4, None),
    Record("lamp", 3, "Reading lamp"),
]
```

- `compact(records)` accepts any iterable of `Record(key, revision, value)`,
  including a one-shot generator, and returns a list. Empty input returns an
  empty list.
- A key can be any hashable Python value. Keys follow Python's dictionary
  rules for identity and equality, so equal keys share a single output
  position and unequal keys with the same hash keep separate positions.
- A key's first occurrence fixes its output position. Its highest revision
  wins, with the later input record winning on a tie. Revisions are integers
  and may be negative.
- A `None` value is a deletion record. It competes by the same revision and
  tie rules and stays in the compacted result if it wins. A later winning
  update can restore the key without moving it. An empty string is an ordinary
  value.

## JSON Lines

Run `python3 -m revision_feed [input.jsonl]` to write a compacted feed to
stdout. Omit the input path to read from stdin. Each nonblank input line is a
JSON object with a string `key`, an integer `revision`, and a `value` that is
a string or null. Extra fields are ignored. Output contains one JSON object per
line in compacted order. `--live-only` drops winning deletion records from the
output after compaction. Invalid input or a file error produces a diagnostic
and a nonzero exit status.

## Tests

From this directory, run `python3 -m pytest`.
