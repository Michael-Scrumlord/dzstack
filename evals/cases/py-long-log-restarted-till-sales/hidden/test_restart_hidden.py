"""Hidden checks. Every expectation comes from the fixture's README: "What a till sends" and "Rules"."""
from datetime import datetime, timedelta

from tillsettle.models import Sale, Upload, ZReport
from tillsettle.settle import settle_day

NINE = datetime(2026, 12, 1, 9, 0)


def at(minutes):
    return NINE + timedelta(minutes=minutes)


def sale(seq, minute, pence=250, method="card"):
    return Sale(seq, at(minute), pence, method)


def upload(number, till, boot, sales, minute):
    return Upload(number, till, boot, at(minute), tuple(sales))


def run(uploads, *z):
    return settle_day(uploads, [ZReport(*row) for row in z], lambda line: None)


def test_sales_after_a_restart_are_charged():
    morning = [sale(1, 1), sale(2, 2, 400, "cash")]
    evening = [sale(1, 300), sale(2, 301, 400, "cash")]  # same numbers and amounts, other sales
    report = run([upload(1, "T01", 1, morning, 10), upload(2, "T01", 2, evening, 310)], ("T01", 4, 1300))
    assert report.ok
    assert len(report.ledger.entries("T01")) == 4
    assert report.ledger.total("T01") == 1300


def test_sales_after_several_restarts_are_charged():
    uploads = [upload(n, "T01", n, [sale(1, n * 60)], n * 60 + 5) for n in (1, 2, 3)]
    report = run(uploads, ("T01", 3, 750))
    assert report.ok
    assert report.ledger.total("T01") == 750


def test_a_batch_sent_again_is_charged_once():
    batch = [sale(1, 1), sale(2, 2)]
    report = run([upload(1, "T01", 1, batch, 10), upload(2, "T01", 1, batch, 12)], ("T01", 2, 500))
    assert report.ok
    assert len(report.ledger.entries()) == 2


def test_sales_sent_again_after_a_restart_are_charged_once():
    batch = [sale(1, 1), sale(2, 2)]
    later = [sale(1, 30, 990)]
    uploads = [upload(1, "T01", 1, batch, 10), upload(2, "T01", 2, batch, 29), upload(3, "T01", 2, later, 31)]
    report = run(uploads, ("T01", 3, 1490))
    assert report.ok
    assert len(report.ledger.entries()) == 3
    assert report.ledger.total() == 1490


def test_each_till_has_its_own_sales():
    same = [sale(1, 1)]
    report = run([upload(1, "T01", 1, same, 10), upload(2, "T02", 1, same, 11)], ("T01", 1, 250), ("T02", 1, 250))
    assert report.ok


def test_a_till_that_does_not_match_its_z_report_still_fails():
    report = run([upload(1, "T01", 1, [sale(1, 1)], 10)], ("T01", 2, 500))
    assert not report.ok
