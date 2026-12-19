"""Query dated occurrences across multiple roster series."""

from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from datetime import date
from heapq import merge
from operator import attrgetter

from .rules import Rule


@dataclass(frozen=True)
class Occurrence:
    """A dated entry to display on the roster."""

    day: date
    series_key: str
    title: str


@dataclass(frozen=True)
class Series:
    """A named rule with optional cancellations on specific dates."""

    key: str
    title: str
    rule: Rule
    excluded: Iterable[date] = ()

    def __post_init__(self) -> None:
        if not self.key:
            raise ValueError("a series needs a key")
        object.__setattr__(self, "excluded", frozenset(self.excluded))

    def _between(self, first: date, last: date) -> Iterator[Occurrence]:
        for day in self.rule.between(first, last):
            if day not in self.excluded:
                yield Occurrence(day, self.key, self.title)


class Calendar:
    """A collection of roster series that can be queried together."""

    def __init__(self, series: Iterable[Series] = ()) -> None:
        self._series: dict[str, Series] = {}
        for item in series:
            self.add(item)

    def add(self, series: Series) -> None:
        """Add one series. Keys must be unique within a calendar."""
        if series.key in self._series:
            raise ValueError(f"duplicate series key: {series.key}")
        self._series[series.key] = series

    def remove(self, series_key: str) -> Series:
        """Remove and return the series for a key, or raise KeyError."""
        return self._series.pop(series_key)

    def between(self, first: date, last: date) -> tuple[Occurrence, ...]:
        """Return the visible occurrences in an inclusive date window."""
        return tuple(self._between(first, last))

    def next_on_or_after(self, first: date, *, through: date) -> Occurrence | None:
        """Return the first visible occurrence through the given last day."""
        return next(self._between(first, through), None)

    def _between(self, first: date, last: date) -> Iterator[Occurrence]:
        streams = (series._between(first, last) for series in self._series.values())
        return merge(*streams, key=attrgetter("day", "series_key"))
