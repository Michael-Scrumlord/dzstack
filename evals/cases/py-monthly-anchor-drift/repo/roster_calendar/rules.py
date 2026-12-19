"""Date-only recurrence rules for roster reminders."""

from calendar import monthrange
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Literal

Frequency = Literal["daily", "weekly", "monthly"]


def _month_distance(first: date, last: date) -> int:
    return (last.year - first.year) * 12 + last.month - first.month


def _add_months(day: date, months: int) -> date:
    year, month_index = divmod(day.year * 12 + day.month - 1 + months, 12)
    month = month_index + 1
    last_day = monthrange(year, month)[1]
    return date(year, month, min(day.day, last_day))


@dataclass(frozen=True)
class Rule:
    """A series of dates starting on a specified local calendar day."""

    start: date
    frequency: Frequency
    interval: int = 1
    count: int | None = None
    until: date | None = None

    def __post_init__(self) -> None:
        if self.frequency not in ("daily", "weekly", "monthly"):
            raise ValueError("unsupported frequency")
        if self.interval < 1:
            raise ValueError("interval must be positive")
        if self.count is not None and self.count < 1:
            raise ValueError("count must be positive")
        if self.until is not None and self.until < self.start:
            raise ValueError("until precedes the start date")

    def between(self, first: date, last: date) -> Iterator[date]:
        """Yield dates within the inclusive window in chronological order."""
        lower = max(self.start, first)
        upper = min(self.until, last) if self.until is not None else last
        if lower > upper:
            return

        if self.frequency == "monthly":
            yield from self._monthly_dates(lower, upper)
        else:
            days = self.interval * (7 if self.frequency == "weekly" else 1)
            yield from self._fixed_dates(lower, upper, days)

    def _last_slot(self, window_slot: int) -> int:
        if self.count is None:
            return window_slot
        return min(window_slot, self.count - 1)

    def _fixed_dates(self, lower: date, upper: date, days: int) -> Iterator[date]:
        lower_offset = (lower - self.start).days
        first_slot = (lower_offset + days - 1) // days
        last_slot = self._last_slot((upper - self.start).days // days)
        for slot in range(first_slot, last_slot + 1):
            yield self.start + timedelta(days=slot * days)

    def _monthly_dates(self, lower: date, upper: date) -> Iterator[date]:
        first_slot = _month_distance(self.start, lower) // self.interval
        last_slot = self._last_slot(
            _month_distance(self.start, upper) // self.interval
        )
        if first_slot > last_slot:
            return

        current = _add_months(self.start, first_slot * self.interval)
        for slot in range(first_slot, last_slot + 1):
            if lower <= current <= upper:
                yield current
            if slot < last_slot:
                current = _add_months(current, self.interval)
