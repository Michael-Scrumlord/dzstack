"""Build ordered warehouse splits from a balance supplied by the caller."""

from collections.abc import Callable, Iterable

from .models import Allocation, InsufficientStock


def plan(
    warehouses: Iterable[str],
    quantity: int,
    capacity: Callable[[str], int],
) -> tuple[Allocation, ...]:
    pending = quantity
    allocations: list[Allocation] = []
    for warehouse in warehouses:
        count = min(pending, capacity(warehouse))
        if count > 0:
            allocations.append(Allocation(warehouse, count))
            pending -= count
        if pending == 0:
            return tuple(allocations)

    raise InsufficientStock(f"insufficient stock for {quantity} units")


def unshipped_tail(
    allocations: tuple[Allocation, ...], shipped: int
) -> tuple[Allocation, ...]:
    """Find the remaining split using the fulfillment cursor."""
    remaining: list[Allocation] = []
    for allocation in allocations:
        skipped = min(shipped, allocation.quantity)
        shipped -= skipped
        count = allocation.quantity - skipped
        if count:
            remaining.append(Allocation(allocation.warehouse, count))
    return tuple(remaining)


def encode(allocations: tuple[Allocation, ...]) -> list[dict]:
    return [
        {"warehouse": row.warehouse, "quantity": row.quantity} for row in allocations
    ]


def decode(rows: list[dict]) -> tuple[Allocation, ...]:
    return tuple(Allocation(row["warehouse"], row["quantity"]) for row in rows)
