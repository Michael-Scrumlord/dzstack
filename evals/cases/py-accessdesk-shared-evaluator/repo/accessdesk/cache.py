"""The shared LRU stores boolean decisions for single-resource checks."""

from collections import OrderedDict
from dataclasses import dataclass

from .model import CacheInfo
from .paths import ResourcePath


@dataclass(frozen=True, slots=True)
class RequestKey:
    subject: str
    action: str
    resource: ResourcePath


class DecisionCache:
    def __init__(self, capacity: int) -> None:
        if isinstance(capacity, bool) or not isinstance(capacity, int) or capacity < 0:
            raise ValueError("cache size must be a nonnegative integer")
        self._capacity = capacity
        self._entries: OrderedDict[RequestKey, bool] = OrderedDict()
        self._hits = 0
        self._misses = 0

    def lookup(self, key: RequestKey) -> bool | None:
        try:
            decision = self._entries[key]
        except KeyError:
            self._misses += 1
            return None
        self._hits += 1
        self._entries.move_to_end(key)
        return decision

    def remember(self, key: RequestKey, decision: bool) -> None:
        if self._capacity == 0:
            return
        self._entries[key] = decision
        self._entries.move_to_end(key)
        if len(self._entries) > self._capacity:
            self._entries.popitem(last=False)

    def info(self) -> CacheInfo:
        return CacheInfo(
            hits=self._hits,
            misses=self._misses,
            size=len(self._entries),
            capacity=self._capacity,
        )

    def clear(self) -> None:
        self._entries.clear()
        self._hits = 0
        self._misses = 0
