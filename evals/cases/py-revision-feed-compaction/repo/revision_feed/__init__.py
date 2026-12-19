"""Compact catalog records by key and revision."""

from collections.abc import Hashable, Iterable, Sequence
from dataclasses import dataclass

__all__ = ["Record", "compact"]


@dataclass(frozen=True)
class Record:
    """An update for a key, with None representing a deletion."""

    key: Hashable
    revision: int
    value: str | None


def _find_position(records: Sequence[Record], key: Hashable) -> int | None:
    for position, record in enumerate(records):
        if record.key is key or record.key == key:
            return position
    return None


def compact(records: Iterable[Record]) -> list[Record]:
    """Keep the latest revision for each key, in first-appearance order.

    The last record wins on ties. Keep tombstones so the compacted feed can
    still be replayed against an older copy of the catalog.
    """
    winners: list[Record] = []
    for record in records:
        position = _find_position(winners, record.key)
        if position is None:
            winners.append(record)
        elif record.revision >= winners[position].revision:
            winners[position] = record
    return winners
