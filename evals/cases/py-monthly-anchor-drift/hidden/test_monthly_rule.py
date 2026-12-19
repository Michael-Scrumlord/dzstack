from datetime import date

import pytest

from roster_calendar import Rule


@pytest.mark.parametrize(("start", "expected"), [
    (
        date(2025, 1, 31),
        [date(2025, 1, 31), date(2025, 2, 28), date(2025, 3, 31),
         date(2025, 4, 30), date(2025, 5, 31)],
    ),
    (
        date(2024, 1, 30),
        [date(2024, 1, 30), date(2024, 2, 29), date(2024, 3, 30),
         date(2024, 4, 30), date(2024, 5, 30)],
    ),
    (
        date(2025, 1, 29),
        [date(2025, 1, 29), date(2025, 2, 28), date(2025, 3, 29),
         date(2025, 4, 29), date(2025, 5, 29)],
    ),
    (
        date(2025, 4, 30),
        [date(2025, 4, 30), date(2025, 5, 30), date(2025, 6, 30),
         date(2025, 7, 30), date(2025, 8, 30)],
    ),
])
def test_each_month_uses_the_original_day_number(start, expected):
    rule = Rule(start, "monthly")
    assert list(rule.between(start, expected[-1])) == expected


def test_adjusted_dates_respect_both_window_endpoints():
    rule = Rule(date(2024, 1, 31), "monthly")
    february_end = date(2024, 2, 29)
    march_end = date(2024, 3, 31)

    assert list(rule.between(february_end, march_end)) == [february_end, march_end]
    assert list(rule.between(date(2024, 3, 1), march_end)) == [march_end]
    assert list(rule.between(february_end, date(2024, 3, 30))) == [february_end]
    assert list(rule.between(date(2024, 4, 29), date(2024, 4, 29))) == []
    assert list(rule.between(date(2024, 4, 30), date(2024, 4, 30))) == [
        date(2024, 4, 30)
    ]


def test_multi_month_interval_keeps_its_phase_across_years_and_windows():
    start = date(2024, 12, 31)
    rule = Rule(start, "monthly", interval=2)
    april_end = date(2025, 4, 30)
    june_end = date(2025, 6, 30)
    august_end = date(2025, 8, 31)

    assert list(rule.between(start, august_end)) == [
        start, date(2025, 2, 28), april_end, june_end, august_end
    ]
    assert list(rule.between(date(2025, 3, 15), august_end)) == [
        april_end, june_end, august_end
    ]
    assert list(rule.between(date(2025, 4, 29), date(2025, 6, 29))) == [april_end]
