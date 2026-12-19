from datetime import date

import pytest

from roster_calendar import Rule


def test_daily_interval_stays_aligned_with_the_start():
    rule = Rule(date(2025, 4, 2), "daily", interval=3)
    assert list(rule.between(date(2025, 4, 6), date(2025, 4, 11))) == [
        date(2025, 4, 8),
        date(2025, 4, 11),
    ]


def test_weekly_count_applies_across_windows():
    rule = Rule(date(2025, 6, 2), "weekly", interval=2, count=3)
    assert list(rule.between(date(2025, 6, 10), date(2025, 7, 31))) == [
        date(2025, 6, 16),
        date(2025, 6, 30),
    ]


def test_monthly_rule_on_a_day_present_in_every_month():
    rule = Rule(date(2025, 1, 12), "monthly", until=date(2025, 3, 12))
    assert list(rule.between(date(2025, 1, 1), date(2025, 12, 31))) == [
        date(2025, 1, 12),
        date(2025, 2, 12),
        date(2025, 3, 12),
    ]


@pytest.mark.parametrize(("year", "last_day"), [(2024, 29), (2025, 28)])
def test_monthly_rule_handles_the_last_day_of_february(year, last_day):
    rule = Rule(date(year, 1, 31), "monthly")
    assert list(rule.between(date(year, 2, 1), date(year, 2, last_day))) == [
        date(year, 2, last_day)
    ]


def test_inverted_window_is_empty():
    rule = Rule(date(2025, 1, 12), "monthly")
    assert list(rule.between(date(2025, 3, 30), date(2025, 3, 1))) == []
