"""Read and write the wire format used by catalog exports."""

import json
from collections.abc import Iterable, Iterator
from typing import TextIO

from . import Record


class FeedFormatError(ValueError):
    """An invalid record in a JSON Lines feed."""

    def __init__(self, line_number: int, reason: str) -> None:
        super().__init__(f"line {line_number}: {reason}")
        self.line_number = line_number


def _decode_record(line: str, line_number: int) -> Record:
    try:
        fields = json.loads(line)
    except json.JSONDecodeError as error:
        raise FeedFormatError(line_number, "invalid JSON") from error

    if not isinstance(fields, dict):
        raise FeedFormatError(line_number, "expected an object")
    if not {"key", "revision", "value"}.issubset(fields):
        raise FeedFormatError(line_number, "expected key, revision, and value")

    key = fields["key"]
    revision = fields["revision"]
    value = fields["value"]
    if not isinstance(key, str):
        raise FeedFormatError(line_number, "key must be a string")
    if type(revision) is not int:
        raise FeedFormatError(line_number, "revision must be an integer")
    if value is not None and not isinstance(value, str):
        raise FeedFormatError(line_number, "value must be a string or null")
    return Record(key, revision, value)


def read_records(lines: Iterable[str]) -> Iterator[Record]:
    """Yield records lazily and report malformed input with its line number."""
    for line_number, line in enumerate(lines, start=1):
        if line.strip():
            yield _decode_record(line, line_number)


def write_records(
    records: Iterable[Record], destination: TextIO, *, live_only: bool = False
) -> None:
    """Write compacted records in order, omitting tombstones for live exports."""
    for record in records:
        if live_only and record.value is None:
            continue
        fields = {
            "key": record.key,
            "revision": record.revision,
            "value": record.value,
        }
        destination.write(json.dumps(fields, ensure_ascii=True))
        destination.write("\n")
