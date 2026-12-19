import pytest

from stockroom import (
    Allocation,
    CorruptJournal,
    FileJournal,
    Inventory,
    MemoryJournal,
    StockLevel,
    Warehouse,
)


WAREHOUSES = [Warehouse("dock", 10), Warehouse("annex", 20)]


def test_file_journal_replays_shipment_and_cancellation(tmp_path):
    path = tmp_path / "stock.jsonl"
    stock = Inventory(WAREHOUSES, FileJournal(path))
    stock.receive("jar", "dock", 6, now=1)
    stock.receive("jar", "annex", 4, now=1)
    hold = stock.reserve("jar", "desk-11", 8, expires_at=25, now=2)
    stock.ship(hold.id, 7, now=3)
    stock.cancel(hold.id, now=4)

    reopened = Inventory(WAREHOUSES, FileJournal(path))
    assert reopened.reservation(hold.id, now=4).status == "cancelled"
    assert reopened.availability("jar", now=4) == {
        "dock": StockLevel(0, 0, 0),
        "annex": StockLevel(3, 0, 3),
    }


def test_in_memory_journal_restores_live_reservation():
    journal = MemoryJournal()
    stock = Inventory(WAREHOUSES, journal)
    stock.receive("jar", "dock", 3, now=0)
    hold = stock.reserve("jar", "desk-12", 2, expires_at=6, now=1)

    reopened = Inventory(WAREHOUSES, journal)
    assert reopened.reservation(hold.id, now=1).remaining == (Allocation("dock", 2),)
    assert reopened.expire(now=6) == (hold.id,)


def test_journal_reports_malformed_line(tmp_path):
    path = tmp_path / "stock.jsonl"
    path.write_text('{"type":"received"\n', encoding="utf-8")

    with pytest.raises(CorruptJournal):
        Inventory(WAREHOUSES, FileJournal(path))
