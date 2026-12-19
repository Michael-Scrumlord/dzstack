"""Due-time index for active customer references.

The stock ledger owns the reservation records. The index supplies references
to their caller in due-time order without walking the full stock ledger.
"""

from collections.abc import Iterator
from heapq import heappop, heappush


Reference = tuple[str, str]


class Deadlines:
    def __init__(self) -> None:
        self._heap: list[tuple[int, Reference]] = []
        self._pending: set[Reference] = set()

    def schedule(self, key: Reference, deadline: int) -> None:
        # Keep one wake-up per customer reference so repeated updates cannot
        # grow the queue before the desk next processes due reservations.
        if key not in self._pending:
            self._pending.add(key)
            heappush(self._heap, (deadline, key))

    def due(self, now: int) -> Iterator[Reference]:
        while self._heap and self._heap[0][0] <= now:
            _, key = heappop(self._heap)
            self._pending.remove(key)
            yield key
