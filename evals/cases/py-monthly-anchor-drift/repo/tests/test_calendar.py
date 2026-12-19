from datetime import date

import pytest

from roster_calendar import Calendar, Occurrence, Rule, Series


def test_calendar_merges_series_by_day_then_key():
    monday = date(2025, 5, 5)
    calendar = Calendar([
        Series("handoff", "Shift handoff", Rule(monday, "daily", count=2)),
        Series("alarm", "Alarm test", Rule(monday, "weekly", count=1)),
    ])

    assert calendar.between(monday, date(2025, 5, 6)) == (
        Occurrence(monday, "alarm", "Alarm test"),
        Occurrence(monday, "handoff", "Shift handoff"),
        Occurrence(date(2025, 5, 6), "handoff", "Shift handoff"),
    )


def test_next_occurrence_skips_canceled_dates():
    first = date(2025, 4, 6)
    second = date(2025, 4, 13)
    calendar = Calendar([
        Series("rounds", "Sunday rounds", Rule(first, "weekly", count=2), [first])
    ])

    assert calendar.next_on_or_after(first, through=first) is None
    assert calendar.next_on_or_after(first, through=second) == Occurrence(
        second, "rounds", "Sunday rounds"
    )
    assert calendar.next_on_or_after(date(2025, 4, 14), through=date(2025, 4, 30)) is None


def test_series_can_be_removed_and_readded_under_the_same_key():
    roster = Calendar()
    first = date(2025, 5, 5)
    series = Series("check", "Equipment check", Rule(first, "monthly"))
    roster.add(series)
    with pytest.raises(ValueError):
        roster.add(series)
    assert roster.remove("check") == series
    assert roster.between(first, first) == ()
    roster.add(series)
    assert roster.between(first, first) == (Occurrence(first, "check", "Equipment check"),)
