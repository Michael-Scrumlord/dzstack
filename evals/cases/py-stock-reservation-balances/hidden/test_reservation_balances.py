import json

import pytest

from stockroom import (
    Allocation,
    FileJournal,
    HoldClosed,
    InsufficientStock,
    Inventory,
    StockLevel,
    Warehouse,
)


WAREHOUSES = (Warehouse("central", 10), Warehouse("annex", 20), Warehouse("yard", 30))


def stocked(journal=None, quantities=(5, 6, 7)):
    stock = Inventory(WAREHOUSES, journal)
    for warehouse, quantity in zip(WAREHOUSES, quantities):
        stock.receive("filter", warehouse.code, quantity, now=0)
    return stock


class TestWarehouseBalances:
    def test_mixed_shipments_use_each_holds_own_remaining_split(self):
        stock = stocked()
        hold = stock.reserve("filter", "order-7", 13, expires_at=30, now=1)
        neighbor = stock.reserve("filter", "order-8", 3, expires_at=30, now=1)

        partial = stock.ship(hold.id, 2, warehouse="yard", now=2)
        assert partial.remaining == (Allocation("central", 5), Allocation("annex", 6))

        with pytest.raises(InsufficientStock):
            stock.ship(hold.id, 1, warehouse="yard", now=2)

        mixed = stock.ship(hold.id, 7, now=3)
        assert mixed.remaining == (Allocation("annex", 4),)
        assert mixed.shipped == 9
        assert mixed.allocations == hold.allocations
        assert stock.reservation(neighbor.id, now=3) == neighbor
        assert stock.availability("filter", now=3) == {
            "central": StockLevel(0, 0, 0),
            "annex": StockLevel(4, 4, 0),
            "yard": StockLevel(5, 3, 2),
        }

        with pytest.raises(InsufficientStock):
            stock.ship(hold.id, 5, now=3)

        assert stock.reservation(hold.id, now=3) == mixed
        assert stock.availability("filter", now=3)["annex"] == StockLevel(4, 4, 0)
        done = stock.ship(hold.id, 4, warehouse="annex", now=4)
        assert (done.status, done.remaining, done.shipped) == ("shipped", (), 13)
        assert stock.availability("filter", now=4) == {
            "central": StockLevel(0, 0, 0),
            "annex": StockLevel(0, 0, 0),
            "yard": StockLevel(5, 3, 2),
        }

    @pytest.mark.parametrize("closure", ["cancelled", "expired"])
    def test_closure_releases_only_unshipped_units_by_warehouse(self, closure):
        stock = stocked(quantities=(4, 6, 8))
        hold = stock.reserve("filter", "order-9", 13, expires_at=10, now=1)
        other = stock.reserve("filter", "order-10", 3, expires_at=20, now=1)

        stock.ship(hold.id, 2, warehouse="annex", now=2)
        stock.ship(hold.id, 1, warehouse="yard", now=3)
        stock.ship(hold.id, 1, now=4)

        if closure == "cancelled":
            stock.cancel(hold.id, now=9)
        else:
            assert list(stock.expire(now=10)) == [hold.id]

        closed = stock.reservation(hold.id, now=10)
        assert (closed.status, closed.remaining, closed.shipped) == (closure, (), 4)
        assert closed.allocations == hold.allocations
        assert stock.reservation(other.id, now=10) == other
        assert stock.availability("filter", now=10) == {
            "central": StockLevel(3, 0, 3),
            "annex": StockLevel(4, 0, 4),
            "yard": StockLevel(7, 3, 4),
        }
        replacement = stock.reserve("filter", "order-9", 9, expires_at=25, now=10)
        assert replacement.id != hold.id
        assert replacement.allocations == (
            Allocation("central", 3),
            Allocation("annex", 4),
            Allocation("yard", 2),
        )


class TestDeadlines:
    def test_extend_shorten_and_renew_back_to_an_earlier_deadline(self):
        stock = stocked()
        extended = stock.reserve("filter", "extend", 2, expires_at=5, now=1)
        shortened = stock.reserve("filter", "shorten", 2, expires_at=16, now=1)
        changed_back = stock.reserve("filter", "back", 2, expires_at=11, now=1)

        stock.renew(extended.id, expires_at=12, now=2)
        stock.renew(shortened.id, expires_at=8, now=2)
        stock.renew(changed_back.id, expires_at=18, now=2)
        stock.renew(changed_back.id, expires_at=11, now=3)
        stock.renew(changed_back.id, expires_at=11, now=4)

        assert not stock.expire(now=5)
        assert not stock.expire(now=7)
        assert list(stock.expire(now=8)) == [shortened.id]
        assert not stock.expire(now=8)
        assert list(stock.expire(now=11)) == [changed_back.id]
        assert list(stock.expire(now=12)) == [extended.id]
        assert not stock.expire(now=18)

    @pytest.mark.parametrize("close_with", ["shipment", "cancellation"])
    def test_old_reference_deadline_cannot_close_a_replacement(self, close_with):
        stock = stocked()
        old = stock.reserve("filter", "same", 2, expires_at=7, now=1)
        stock.receive("cover", "central", 4, now=1)
        other = stock.reserve("cover", "same", 4, expires_at=7, now=1)

        if close_with == "shipment":
            stock.ship(old.id, 2, now=2)
        else:
            stock.cancel(old.id, now=2)
        current = stock.reserve("filter", "same", 4, expires_at=20, now=3)
        stock.renew(current.id, expires_at=12, now=4)

        assert list(stock.expire(now=7)) == [other.id]
        assert stock.reservation(current.id, now=7).status == "active"
        assert sum(level.held for level in stock.availability("filter", now=7).values()) == 4
        assert list(stock.expire(now=12)) == [current.id]
        expected_status = "shipped" if close_with == "shipment" else "cancelled"
        assert stock.reservation(old.id, now=12).status == expected_status
        assert not stock.expire(now=20)

    @pytest.mark.parametrize("operation", ["ship", "renew", "cancel"])
    def test_commands_sweep_all_due_holds_before_business_rules(self, operation):
        stock = stocked()
        target = stock.reserve("filter", "same", 4, expires_at=15, now=1)
        stock.receive("cover", "annex", 3, now=1)
        other = stock.reserve("cover", "same", 3, expires_at=6, now=1)
        stock.renew(target.id, expires_at=6, now=2)
        stock.ship(target.id, 1, now=3)

        with pytest.raises(HoldClosed):
            if operation == "ship":
                stock.ship(target.id, 1, now=6)
            elif operation == "renew":
                stock.renew(target.id, expires_at=10, now=6)
            else:
                stock.cancel(target.id, now=6)

        assert not stock.expire(now=6)
        assert stock.reservation(target.id, now=6).status == "expired"
        assert stock.reservation(other.id, now=6).status == "expired"
        assert stock.availability("filter", now=6)["central"] == StockLevel(4, 0, 4)


class TestJournalReplay:
    def test_open_old_journal_continue_shipping_and_expire_at_renewed_deadline(self, tmp_path):
        path = tmp_path / "existing.jsonl"
        # A compatible journal made before the repair. The original hold used
        # the same reference, and the replacement shipped from the annex first.
        entries = [
            {"type": "received", "sku": "filter", "warehouse": "central", "quantity": 6},
            {"type": "received", "sku": "filter", "warehouse": "annex", "quantity": 8},
            {
                "type": "reserved", "id": 41, "sku": "filter", "reference": "desk",
                "expires_at": 7, "allocations": [{"warehouse": "central", "quantity": 2}],
            },
            {"type": "closed", "id": 41, "reason": "cancelled"},
            {
                "type": "reserved", "id": 44, "sku": "filter", "reference": "desk",
                "expires_at": 10,
                "allocations": [
                    {"warehouse": "central", "quantity": 6},
                    {"warehouse": "annex", "quantity": 4},
                ],
            },
            {
                "type": "shipped", "id": 44,
                "allocations": [{"warehouse": "annex", "quantity": 3}],
            },
            {"type": "renewed", "id": 44, "expires_at": 15},
        ]
        path.write_text("".join(json.dumps(entry) + "\n" for entry in entries), encoding="utf-8")

        stock = Inventory(WAREHOUSES, FileJournal(path))
        before = stock.reservation(44, now=10)
        assert (before.status, before.expires_at, before.shipped) == ("active", 15, 3)
        assert before.remaining == (Allocation("central", 6), Allocation("annex", 1))
        assert stock.reservation(41, now=10).status == "cancelled"
        assert stock.availability("filter", now=10) == {
            "central": StockLevel(6, 6, 0),
            "annex": StockLevel(5, 1, 4),
            "yard": StockLevel(0, 0, 0),
        }

        stock.ship(44, 4, now=11)
        stock.renew(44, expires_at=13, now=11)

        stock = Inventory(WAREHOUSES, FileJournal(path))
        assert stock.reservation(44, now=12).remaining == (
            Allocation("central", 2),
            Allocation("annex", 1),
        )
        assert stock.availability("filter", now=13) == {
            "central": StockLevel(2, 0, 2),
            "annex": StockLevel(5, 0, 5),
            "yard": StockLevel(0, 0, 0),
        }

        stock = Inventory(WAREHOUSES, FileJournal(path))
        after = stock.reservation(44, now=13)
        assert (after.status, after.shipped, after.remaining) == ("expired", 7, ())
        next_hold = stock.reserve("filter", "desk", 4, expires_at=24, now=13)
        assert next_hold.id not in {41, 44}
        assert next_hold.allocations == (Allocation("central", 2), Allocation("annex", 2))
        assert not stock.expire(now=15)
        assert list(stock.expire(now=24)) == [next_hold.id]

    def test_replay_partial_cancellation_preserves_other_holds(self, tmp_path):
        path = tmp_path / "stock.jsonl"
        stock = stocked(FileJournal(path))
        hold = stock.reserve("filter", "desk", 9, expires_at=8, now=1)
        other = stock.reserve("filter", "other", 3, expires_at=20, now=1)
        stock.ship(hold.id, 2, warehouse="annex", now=2)
        stock.cancel(hold.id, now=3)

        reopened = Inventory(WAREHOUSES, FileJournal(path))
        assert reopened.reservation(other.id, now=4) == other
        assert reopened.availability("filter", now=4) == {
            "central": StockLevel(5, 0, 5),
            "annex": StockLevel(4, 2, 2),
            "yard": StockLevel(7, 1, 6),
        }
        assert not reopened.expire(now=8)
        assert list(reopened.expire(now=20)) == [other.id]
        assert reopened.availability("filter", now=20)["annex"] == StockLevel(4, 0, 4)
