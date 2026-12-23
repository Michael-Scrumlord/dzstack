"""Settles whole days from the fixture's upload server and checks what the ledger charged against the Z reports."""
from datetime import date, timedelta

from tillsettle.feed import load_day
from tillsettle.settle import settle_day

first = date(2026, 12, 1)
for offset in range(31):
    day = first + timedelta(days=offset)
    uploads, z_reports = load_day(day)
    report = settle_day(uploads, z_reports, lambda line: None)
    for z in z_reports:
        got = (len(report.ledger.entries(z.terminal)), report.ledger.total(z.terminal))
        assert got == (z.count, z.pence), f"{day} {z.terminal}: ledger {got}, Z report {(z.count, z.pence)}"
    assert report.ok, f"{day}: not ok"
print("31 days balance")
