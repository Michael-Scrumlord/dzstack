from datetime import datetime, timedelta

from tillsettle.models import Sale, Upload, ZReport
from tillsettle.settle import settle_day

NINE = datetime(2026, 12, 1, 9, 0)


def sale(seq, pence=250, method="card"):
    return Sale(seq, NINE + timedelta(minutes=seq), pence, method)


def upload(number, till, sales, boot=1):
    return Upload(number, till, boot, NINE + timedelta(hours=1, minutes=number), tuple(sales))


def test_a_balanced_day_is_sent():
    lines = []
    report = settle_day([upload(1, "T01", [sale(1), sale(2, 400, "cash")])], [ZReport("T01", 2, 650)], lines.append)
    assert report.ok
    assert lines[-1] == "settlement sent: 6.47"


def test_a_batch_sent_twice_is_charged_once():
    batch = [sale(1), sale(2)]
    report = settle_day([upload(1, "T01", batch), upload(2, "T01", batch)], [ZReport("T01", 2, 500)], lambda line: None)
    assert report.ok
    assert len(report.ledger.entries()) == 2


def test_two_tills_count_their_own_receipts():
    uploads = [upload(1, "T01", [sale(1)]), upload(2, "T02", [sale(1)])]
    report = settle_day(uploads, [ZReport("T01", 1, 250), ZReport("T02", 1, 250)], lambda line: None)
    assert report.ok


def test_a_missing_sale_stops_the_transfer():
    lines = []
    report = settle_day([upload(1, "T01", [sale(1)])], [ZReport("T01", 2, 500)], lines.append)
    assert not report.ok
    assert [b.terminal for b in report.short_lines] == ["T01"]
    assert "nothing sent to the bank" in lines[-1]
