"""Materialized stock counts and reservation state rebuilt from journal entries."""

from dataclasses import dataclass

from .allocation import decode, unshipped_tail
from .deadlines import Reference
from .models import Allocation, HoldStatus, Reservation, StockLevel, UnknownHold


@dataclass
class _Bin:
    on_hand: int = 0
    held: int = 0

    def snapshot(self) -> StockLevel:
        return StockLevel(self.on_hand, self.held, self.on_hand - self.held)


@dataclass
class Hold:
    id: int
    sku: str
    reference: str
    expires_at: int
    allocations: tuple[Allocation, ...]
    shipped: int = 0
    status: HoldStatus = "active"

    @property
    def key(self) -> Reference:
        return (self.sku, self.reference)

    def remaining(self) -> tuple[Allocation, ...]:
        if self.status != "active":
            return ()
        return unshipped_tail(self.allocations, self.shipped)

    def snapshot(self) -> Reservation:
        return Reservation(
            id=self.id,
            sku=self.sku,
            reference=self.reference,
            expires_at=self.expires_at,
            allocations=self.allocations,
            remaining=self.remaining(),
            shipped=self.shipped,
            status=self.status,
        )


class Ledger:
    def __init__(self) -> None:
        self._bins: dict[tuple[str, str], _Bin] = {}
        self._holds: dict[int, Hold] = {}
        self._active: dict[Reference, int] = {}
        self.next_id = 1

    def _bin(self, sku: str, warehouse: str) -> _Bin:
        return self._bins.setdefault((sku, warehouse), _Bin())

    def level(self, sku: str, warehouse: str) -> StockLevel:
        bin_ = self._bins.get((sku, warehouse))
        return bin_.snapshot() if bin_ is not None else StockLevel(0, 0, 0)

    def hold(self, hold_id: int) -> Hold:
        try:
            return self._holds[hold_id]
        except KeyError:
            raise UnknownHold(hold_id) from None

    def active(self, key: Reference) -> Hold | None:
        hold_id = self._active.get(key)
        return self._holds[hold_id] if hold_id is not None else None

    def receive(self, sku: str, warehouse: str, quantity: int) -> None:
        self._bin(sku, warehouse).on_hand += quantity

    def open(self, entry: dict) -> Hold:
        hold = Hold(
            id=entry["id"],
            sku=entry["sku"],
            reference=entry["reference"],
            expires_at=entry["expires_at"],
            allocations=decode(entry["allocations"]),
        )
        for row in hold.allocations:
            self._bin(hold.sku, row.warehouse).held += row.quantity
        self._holds[hold.id] = hold
        self._active[hold.key] = hold.id
        self.next_id = max(self.next_id, hold.id + 1)
        return hold

    def ship(self, hold: Hold, allocations: tuple[Allocation, ...]) -> None:
        for row in allocations:
            bin_ = self._bin(hold.sku, row.warehouse)
            bin_.held -= row.quantity
            bin_.on_hand -= row.quantity
            hold.shipped += row.quantity
        if not hold.remaining():
            self._finish(hold, "shipped")

    def close(self, hold: Hold, reason: HoldStatus) -> None:
        for row in hold.remaining():
            self._bin(hold.sku, row.warehouse).held -= row.quantity
        self._finish(hold, reason)

    def _finish(self, hold: Hold, status: HoldStatus) -> None:
        hold.status = status
        del self._active[hold.key]
