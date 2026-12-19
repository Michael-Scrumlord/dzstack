from datetime import date

import pytest

from roster_calendar import Calendar, Rule, Series


@pytest.mark.parametrize(("cutoff", "expected_days"), [
    (date(2025, 3, 30), [date(2025, 2, 28)]),
    (date(2025, 3, 31), [date(2025, 2, 28), date(2025, 3, 31)]),
])
def test_until_uses_the_scheduled_day_and_includes_the_cutoff(cutoff, expected_days):
    rule = Rule(date(2025, 1, 31), "monthly", count=6, until=cutoff)
    calendar = Calendar([Series("reading", "Meter reading", rule)])

    entries = calendar.between(date(2025, 2, 1), date(2025, 5, 31))

    assert [entry.day for entry in entries] == expected_days


def test_calendar_views_share_dates_and_exclusions_within_the_count():
    start = date(2024, 12, 31)
    february_end = date(2025, 2, 28)
    april_end = date(2025, 4, 30)
    handoff = Series(
        "handoff",
        "Closing handoff",
        Rule(start, "monthly", interval=2, count=3, until=date(2025, 8, 31)),
        excluded=[february_end],
    )
    audit = Series(
        "audit",
        "Roster audit",
        Rule(april_end, "daily", count=1),
    )
    calendar = Calendar([handoff, audit])
    last = date(2025, 8, 31)
    expected = [
        (april_end, "audit", "Roster audit"),
        (april_end, "handoff", "Closing handoff"),
    ]

    for first in (date(2025, 1, 1), date(2025, 3, 1), april_end):
        entries = calendar.between(first, last)
        assert [(entry.day, entry.series_key, entry.title) for entry in entries] == expected

    next_entry = calendar.next_on_or_after(february_end, through=last)
    assert next_entry is not None
    assert (next_entry.day, next_entry.series_key, next_entry.title) == expected[0]
    assert calendar.next_on_or_after(february_end, through=date(2025, 4, 29)) is None
    assert calendar.next_on_or_after(date(2025, 5, 1), through=last) is None
