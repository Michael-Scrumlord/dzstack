import pytest

from stockroom import (
    Allocation,
    HoldClosed,
    InsufficientStock,
    Inventory,
    ReferenceInUse,
    StockLevel,
    UnknownHold,
    Warehouse,
)


@pytest.fixture
def inventory():
    stock = Inventory([Warehouse("north", 20), Warehouse("south", 10)])
    stock.receive("cup", "north", 8, now=0)
    stock.receive("cup", "south", 4, now=0)
    return stock


def test_reserve_across_warehouses_in_priority_order(inventory):
    hold = inventory.reserve("cup", "desk-1", 7, expires_at=12, now=1)

    assert hold.allocations == (Allocation("south", 4), Allocation("north", 3))
    assert hold.remaining == hold.allocations
    assert inventory.availability("cup", now=1) == {
        "north": StockLevel(8, 3, 5),
        "south": StockLevel(4, 4, 0),
    }


def test_equal_priorities_are_ordered_by_code():
    stock = Inventory([Warehouse("south", 1), Warehouse("north", 1)])
    for code in ("north", "south"):
        stock.receive("cup", code, 3, now=0)

    hold = stock.reserve("cup", "desk-1", 4, expires_at=10, now=1)
    assert hold.allocations == (Allocation("north", 3), Allocation("south", 1))


def test_insufficient_reservation_leaves_stock_unchanged(inventory):
    before = inventory.availability("cup", now=0)

    with pytest.raises(InsufficientStock):
        inventory.reserve("cup", "desk-1", 13, expires_at=12, now=1)

    assert inventory.availability("cup", now=1) == before


def test_active_reference_is_per_sku(inventory):
    inventory.receive("plate", "south", 2, now=0)
    first = inventory.reserve("cup", "desk-1", 2, expires_at=12, now=1)
    other = inventory.reserve("plate", "desk-1", 2, expires_at=12, now=1)

    with pytest.raises(ReferenceInUse):
        inventory.reserve("cup", "desk-1", 1, expires_at=12, now=1)

    assert first.id != other.id


def test_partial_then_full_shipment(inventory):
    hold = inventory.reserve("cup", "desk-1", 7, expires_at=12, now=1)
    partial = inventory.ship(hold.id, 5, now=2)
    assert partial.shipped == 5
    assert partial.remaining == (Allocation("north", 2),)

    done = inventory.ship(hold.id, 2, now=3)
    assert done.status == "shipped"
    assert done.remaining == ()
    assert inventory.availability("cup", now=3) == {
        "north": StockLevel(5, 0, 5),
        "south": StockLevel(0, 0, 0),
    }

    with pytest.raises(HoldClosed):
        inventory.cancel(hold.id, now=3)


def test_cancel_restores_available_without_changing_physical_stock(inventory):
    hold = inventory.reserve("cup", "desk-1", 7, expires_at=12, now=1)
    inventory.ship(hold.id, 1, now=2)

    closed = inventory.cancel(hold.id, now=3)
    assert closed.shipped == 1
    assert closed.status == "cancelled"
    assert closed.remaining == ()
    assert hold.remaining == hold.allocations
    assert inventory.availability("cup", now=3) == {
        "north": StockLevel(8, 0, 8),
        "south": StockLevel(3, 0, 3),
    }


def test_expire_at_deadline_and_reuse_reference(inventory):
    hold = inventory.reserve("cup", "desk-1", 6, expires_at=12, now=1)

    assert inventory.expire(now=11) == ()
    assert inventory.expire(now=12) == (hold.id,)
    assert inventory.reservation(hold.id, now=12).status == "expired"

    replacement = inventory.reserve("cup", "desk-1", 7, expires_at=20, now=12)
    assert replacement.id != hold.id
    assert replacement.status == "active"


def test_lookup_unknown_hold(inventory):
    with pytest.raises(UnknownHold):
        inventory.reservation(92, now=1)


@pytest.mark.parametrize("quantity", [0, -1, True, 1.5])
def test_reject_invalid_receipt_quantity(inventory, quantity):
    with pytest.raises(ValueError):
        inventory.receive("cup", "north", quantity, now=1)

    assert inventory.availability("cup", now=1)["north"] == StockLevel(8, 0, 8)
