# Stockroom

Stockroom is the inventory component for a fulfillment desk. It tracks physical
stock and order holds across warehouses. It can run in memory for a batch job or
rebuild its state from a local journal when the desk service restarts.

Run the tests from the project root with `python3 -m pytest`. The package uses
only the standard library and supports Python 3.11.

## Using the inventory

```python
from stockroom import FileJournal, Inventory, Warehouse

locations = [Warehouse("west", priority=10), Warehouse("east", priority=20)]
stock = Inventory(locations, journal=FileJournal("stock.jsonl"))
stock.receive("mug", "west", 3, now=1)
stock.receive("mug", "east", 5, now=1)
order = stock.reserve("mug", "order-817", 6, expires_at=20, now=2)
stock.ship(order.id, 2, warehouse="east", now=3)
print(stock.availability("mug", now=3))
```

`Inventory` accepts a fixed collection of warehouses and an optional journal.
It uses `MemoryJournal` when omitted. Use the same warehouse configuration when
reopening a journal. Receipts add physical stock at one warehouse. Warehouses
are picked by ascending priority, with code breaking ties. For each SKU and
warehouse, `availability(sku, now=...)` reports `StockLevel(on_hand, held,
available)` with `available = on_hand - held`. Configured warehouses without
stock for that SKU are included with zeroes.

The desk supplies integer timestamps. Supply nondecreasing `now` values across
calls for a stockroom, including after restart. Calls at the same timestamp
are applied in the order received. Every public inventory operation that takes
`now` first expires all active holds due at or before that instant, across all
SKUs. This includes reads and calls that subsequently fail a business rule.
`expire(now=...)` exposes the same sweep and returns the IDs it expired, in
unspecified order. Merely constructing an inventory does not advance time.

## Reservations and shipments

- `reserve(sku, reference, quantity, expires_at=..., now=...)` allocates from
  available stock in pick order. It either holds the entire quantity or raises
  `InsufficientStock` without placing any of the requested hold. An active
  reference is unique per SKU. A closed hold frees the reference for reuse and
  retains its own ID and history. Expiry must be strictly after `now`.
- The returned snapshot and `reservation(id, now=...)` expose the original
  ordered `allocations`, current positive `remaining` allocations in the same
  order, cumulative `shipped` units, the current `expires_at`, and a `status`
  of `"active"`, `"shipped"`, `"cancelled"`, or `"expired"`. Previously returned
  snapshots do not change. Closed holds have empty `remaining`.
- `ship(id, quantity, now=...)` picks against the **remaining units of that
  reservation** in the original pick order. A shipment specifying
  `warehouse=...` fills exclusively from the balance held for that reservation
  at that warehouse. Physical stock there, or stock held by another order,
  cannot cover a shortfall. Both forms can be mixed within the same hold.
  Each shipment reduces physical stock and the held quantity at the actual
  shipping warehouses by the same amounts. A shipment larger than the
  applicable balance raises `InsufficientStock` without shipping any units.
  Shipping the last units closes the hold.
- `cancel(id, now=...)` and expiry release only the unshipped units, at the
  warehouses still holding them. Neither adds to physical stock. All past
  shipments stay reflected in the stock ledger.
- `renew(id, expires_at=..., now=...)` replaces the current expiry of an active
  hold. The new deadline can be earlier, later, or the same as its current
  deadline, but must be strictly after `now`. Renewal preserves the ID,
  allocations, and shipment history. Only the current deadline governs expiry.
  Closing a hold ends its deadline, even when a new hold reuses its reference.
- Shipment, cancellation, and renewal raise `HoldClosed` for a closed hold.
  Looking up an unknown ID raises `UnknownHold`. Duplicate active references
  raise `ReferenceInUse`. Quantities must be positive integers.

All mutations that target a hold return its post-operation snapshot.

## Journal compatibility

`FileJournal` stores one JSON object per line, in append order. Stockroom writes
receipts, reservations, shipments, renewals, and closures. Reopening replays the
entries in order without consulting a clock. It must restore both present
balances and the state needed to process future shipments and deadlines.
`MemoryJournal` offers the same append and replay interface for in-process use.

The existing journal format is below. Allocation lists contain
`{"warehouse": "west", "quantity": 3}` objects. Recorded shipment splits are
authoritative even when a shipment skipped an earlier warehouse. They do not
rewrite the reservation's original split. A `closed` entry releases the
balance left by preceding shipments for that ID. The last shipment can close
a fully filled hold on its own. Journal entries for historical closed holds
are retained along with any newer records that reuse the reference.

| `type` | Remaining fields |
| --- | --- |
| `received` | `sku`, `warehouse`, `quantity` |
| `reserved` | `id` (integer), `sku`, `reference`, `expires_at`, `allocations` |
| `shipped` | `id`, `allocations` (the units actually shipped) |
| `renewed` | `id`, `expires_at` |
| `closed` | `id`, `reason` (`"cancelled"` or `"expired"`) |

A journal belongs to one writer. Copying or reopening a journal should be done
after the latest write has finished.
