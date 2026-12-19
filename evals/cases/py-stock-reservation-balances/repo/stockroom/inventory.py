"""Stockroom command API and journal dispatcher."""

from collections.abc import Iterable

from .allocation import decode, encode, plan
from .deadlines import Deadlines
from .journal import CorruptJournal, Journal, MemoryJournal
from .ledger import Hold, Ledger
from .models import (
    HoldClosed,
    ReferenceInUse,
    Reservation,
    StockLevel,
    Warehouse,
)


class Inventory:
    def __init__(
        self,
        warehouses: Iterable[Warehouse],
        journal: Journal | None = None,
    ) -> None:
        locations = sorted(warehouses, key=lambda site: (site.priority, site.code))
        self._warehouses = tuple(site.code for site in locations)
        if len(set(self._warehouses)) != len(self._warehouses):
            raise ValueError("warehouse codes must be unique")

        self._journal = MemoryJournal() if journal is None else journal
        self._ledger = Ledger()
        self._deadlines = Deadlines()
        for entry in self._journal.entries():
            self._apply(entry)

    def receive(self, sku: str, warehouse: str, quantity: int, *, now: int) -> None:
        self.expire(now=now)
        self._check_warehouse(warehouse)
        self._check_quantity(quantity)
        self._record(
            {
                "type": "received",
                "sku": sku,
                "warehouse": warehouse,
                "quantity": quantity,
            }
        )

    def reserve(
        self,
        sku: str,
        reference: str,
        quantity: int,
        *,
        expires_at: int,
        now: int,
    ) -> Reservation:
        self.expire(now=now)
        self._check_quantity(quantity)
        self._check_expiry(expires_at, now)
        if self._ledger.active((sku, reference)) is not None:
            raise ReferenceInUse(reference)

        allocations = plan(
            self._warehouses,
            quantity,
            lambda warehouse: self._ledger.level(sku, warehouse).available,
        )
        hold_id = self._ledger.next_id
        self._record(
            {
                "type": "reserved",
                "id": hold_id,
                "sku": sku,
                "reference": reference,
                "expires_at": expires_at,
                "allocations": encode(allocations),
            }
        )
        return self._ledger.hold(hold_id).snapshot()

    def ship(
        self,
        hold_id: int,
        quantity: int,
        *,
        now: int,
        warehouse: str | None = None,
    ) -> Reservation:
        self.expire(now=now)
        hold = self._active_hold(hold_id)
        self._check_quantity(quantity)
        remaining = {row.warehouse: row.quantity for row in hold.remaining()}
        locations = remaining.keys()
        if warehouse is not None:
            self._check_warehouse(warehouse)
            locations = (warehouse,)

        allocations = plan(locations, quantity, lambda code: remaining.get(code, 0))
        self._record({"type": "shipped", "id": hold_id, "allocations": encode(allocations)})
        return hold.snapshot()

    def renew(self, hold_id: int, *, expires_at: int, now: int) -> Reservation:
        self.expire(now=now)
        hold = self._active_hold(hold_id)
        self._check_expiry(expires_at, now)
        self._record({"type": "renewed", "id": hold_id, "expires_at": expires_at})
        return hold.snapshot()

    def cancel(self, hold_id: int, *, now: int) -> Reservation:
        self.expire(now=now)
        hold = self._active_hold(hold_id)
        self._record({"type": "closed", "id": hold_id, "reason": "cancelled"})
        return hold.snapshot()

    def expire(self, *, now: int) -> tuple[int, ...]:
        expired = []
        for key in self._deadlines.due(now):
            hold = self._ledger.active(key)
            if hold is not None:
                self._record({"type": "closed", "id": hold.id, "reason": "expired"})
                expired.append(hold.id)
        return tuple(expired)

    def reservation(self, hold_id: int, *, now: int) -> Reservation:
        self.expire(now=now)
        return self._ledger.hold(hold_id).snapshot()

    def availability(self, sku: str, *, now: int) -> dict[str, StockLevel]:
        self.expire(now=now)
        return {
            warehouse: self._ledger.level(sku, warehouse)
            for warehouse in self._warehouses
        }

    def _active_hold(self, hold_id: int) -> Hold:
        hold = self._ledger.hold(hold_id)
        if hold.status != "active":
            raise HoldClosed(hold_id)
        return hold

    def _record(self, entry: dict) -> None:
        self._journal.append(entry)
        self._apply(entry)

    def _apply(self, entry: dict) -> None:
        kind = entry.get("type")
        if kind == "received":
            self._ledger.receive(entry["sku"], entry["warehouse"], entry["quantity"])
        elif kind == "reserved":
            hold = self._ledger.open(entry)
            self._deadlines.schedule(hold.key, hold.expires_at)
        elif kind == "shipped":
            self._ledger.ship(self._ledger.hold(entry["id"]), decode(entry["allocations"]))
        elif kind == "renewed":
            hold = self._ledger.hold(entry["id"])
            hold.expires_at = entry["expires_at"]
            self._deadlines.schedule(hold.key, hold.expires_at)
        elif kind == "closed":
            self._ledger.close(self._ledger.hold(entry["id"]), entry["reason"])
        else:
            raise CorruptJournal(f"unknown entry type {kind!r}")

    def _check_warehouse(self, warehouse: str) -> None:
        if warehouse not in self._warehouses:
            raise ValueError(f"unknown warehouse {warehouse!r}")

    @staticmethod
    def _check_quantity(quantity: int) -> None:
        if type(quantity) is not int or quantity <= 0:
            raise ValueError("quantity must be a positive integer")

    @staticmethod
    def _check_expiry(expires_at: int, now: int) -> None:
        if expires_at <= now:
            raise ValueError("expiry must be after the operation time")
