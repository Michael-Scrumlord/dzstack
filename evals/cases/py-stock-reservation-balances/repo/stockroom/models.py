"""Public values and errors shared by the fulfillment desk."""

from dataclasses import dataclass
from typing import Literal


class InventoryError(Exception):
    """A business rule rejected an inventory operation."""


class InsufficientStock(InventoryError):
    """There are too few units in the applicable balance."""


class ReferenceInUse(InventoryError):
    """An active reservation already holds this SKU and reference."""


class UnknownHold(InventoryError):
    """The reservation ID does not exist."""


class HoldClosed(InventoryError):
    """The reservation has already closed."""


HoldStatus = Literal["active", "shipped", "cancelled", "expired"]


@dataclass(frozen=True)
class Warehouse:
    code: str
    priority: int


@dataclass(frozen=True)
class Allocation:
    warehouse: str
    quantity: int


@dataclass(frozen=True)
class StockLevel:
    on_hand: int
    held: int
    available: int


@dataclass(frozen=True)
class Reservation:
    id: int
    sku: str
    reference: str
    expires_at: int
    allocations: tuple[Allocation, ...]
    remaining: tuple[Allocation, ...]
    shipped: int
    status: HoldStatus
