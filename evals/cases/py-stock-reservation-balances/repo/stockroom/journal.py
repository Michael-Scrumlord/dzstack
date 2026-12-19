"""Storage adapters for the append-only inventory journal."""

import json
from collections.abc import Iterable
from copy import deepcopy
from pathlib import Path
from typing import Protocol


class CorruptJournal(ValueError):
    """The journal could not be read as inventory entries."""


class Journal(Protocol):
    def entries(self) -> Iterable[dict]:
        """Read entries in the order in which they were appended."""
        ...

    def append(self, entry: dict) -> None:
        """Record an entry before it is applied to the live inventory."""
        ...


class MemoryJournal:
    def __init__(self) -> None:
        self._entries: list[dict] = []

    def entries(self) -> Iterable[dict]:
        return deepcopy(self._entries)

    def append(self, entry: dict) -> None:
        self._entries.append(deepcopy(entry))


class FileJournal:
    def __init__(self, path: str | Path) -> None:
        self.path = Path(path)

    def entries(self) -> Iterable[dict]:
        try:
            source = self.path.open(encoding="utf-8")
        except FileNotFoundError:
            return

        with source:
            for number, line in enumerate(source, start=1):
                try:
                    entry = json.loads(line)
                except json.JSONDecodeError as exc:
                    raise CorruptJournal(
                        f"invalid JSON on journal line {number}"
                    ) from exc
                if not isinstance(entry, dict):
                    raise CorruptJournal(f"expected object on journal line {number}")
                yield entry

    def append(self, entry: dict) -> None:
        line = json.dumps(entry, separators=(",", ":"))
        with self.path.open("a", encoding="utf-8") as target:
            target.write(line + "\n")
