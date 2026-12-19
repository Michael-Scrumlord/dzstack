# Roster Calendar

Roster Calendar expands all-day reminders for rotating duties, handoffs, and
other recurring work. It uses local calendar dates represented by
`datetime.date`.

```python
from datetime import date
from roster_calendar import Calendar, Rule, Series

handoff = Series(
    key="handoff",
    title="Evening handoff",
    rule=Rule(date(2025, 1, 31), "monthly", count=5),
    excluded=(date(2025, 2, 28),),
)
calendar = Calendar([handoff])
rows = calendar.between(date(2025, 2, 1), date(2025, 4, 30))
next_row = calendar.next_on_or_after(date(2025, 2, 1), through=date(2025, 4, 30))
```

## Recurrence rules

- `Rule(start, frequency, interval=1, count=None, until=None)` starts on
  `start`. The frequency is `daily`, `weekly`, or `monthly`. The positive
  integer interval is measured in those units. A two-month rule starting
  in December uses December, February, April, and so on.
- Monthly rules use the day number from `start` for every eligible month.
  If that month is too short, use its last calendar day, including February
  29 in a leap year. The adjustment applies only to that month. An April 30
  start therefore uses May 30, and a January 31 start uses March 31 after
  the February adjustment. A date's inclusion in a query uses its actual
  adjusted day.
- `count`, when given, is a positive cap on dates from the start of the
  rule. The start date and dates adjusted to month end each count once.
  Days before a query still count. `until`, when given, is inclusive and
  compares to the resulting scheduled date. When both limits are given,
  both apply.

## Calendar queries

- `Rule.between(first, last)` yields scheduled dates in chronological
  order. Both endpoints are inclusive. A window ending before it starts is
  empty.
- A `Series` assigns a unique key and a title to a rule. The optional
  `excluded` collection cancels exact scheduled dates and never extends
  the rule's count.
- `Calendar.between(first, last)` returns a tuple of `Occurrence` records
  with `day`, `series_key`, and `title` fields. It applies exclusions and
  sorts by date and then series key. Like rule queries, its windows include
  both endpoints.
- `Calendar.next_on_or_after(first, through=last)` returns the first
  occurrence from that same inclusive window, or `None` if it is empty.

## Running the tests

From the project root, run `python3 -m pytest`.
