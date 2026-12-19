import pytest

from stockroom import Allocation, InsufficientStock, Inventory, StockLevel, Warehouse


def test_directed_shipment_at_first_warehouse():
    stock = Inventory([Warehouse("main", 1), Warehouse("overflow", 2)])
    stock.receive("lid", "main", 5, now=0)
    stock.receive("lid", "overflow", 5, now=0)
    hold = stock.reserve("lid", "desk-1", 7, expires_at=15, now=1)

    partial = stock.ship(hold.id, 2, warehouse="main", now=2)
    assert partial.remaining == (Allocation("main", 3), Allocation("overflow", 2))
    assert stock.availability("lid", now=2)["main"] == StockLevel(3, 3, 0)


def test_directed_shipment_cannot_use_unreserved_stock():
    stock = Inventory([Warehouse("main", 1), Warehouse("overflow", 2)])
    stock.receive("lid", "main", 5, now=0)
    stock.receive("lid", "overflow", 5, now=0)
    hold = stock.reserve("lid", "desk-1", 7, expires_at=15, now=1)

    with pytest.raises(InsufficientStock):
        stock.ship(hold.id, 3, warehouse="overflow", now=2)

    assert stock.reservation(hold.id, now=2) == hold


def test_catalog_warehouse_without_sku_receipt_is_visible():
    stock = Inventory([Warehouse("main", 1), Warehouse("overflow", 2)])
    stock.receive("lid", "main", 3, now=0)

    assert stock.availability("lid", now=0) == {
        "main": StockLevel(3, 0, 3),
        "overflow": StockLevel(0, 0, 0),
    }
