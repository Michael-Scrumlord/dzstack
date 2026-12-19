"""A temporary lookup table for batch requests on a folder tree."""

from collections.abc import Iterator
from dataclasses import dataclass, field
from typing import Generic, TypeVar

from .paths import ResourcePath

T = TypeVar("T")


@dataclass(slots=True)
class _Branch(Generic[T]):
    values: list[T] = field(default_factory=list)
    children: dict[str, "_Branch[T]"] = field(default_factory=dict)


class PrefixIndex(Generic[T]):
    """Store values at a scope and visit only ancestors of a requested path."""

    def __init__(self) -> None:
        self._root: _Branch[T] = _Branch()

    def add(self, scope: ResourcePath, value: T) -> None:
        branch = self._root
        for segment in scope:
            child = branch.children.get(segment)
            if child is None:
                child = _Branch()
                branch.children[segment] = child
            branch = child
        branch.values.append(value)

    def on_path(self, path: ResourcePath) -> Iterator[T]:
        branch = self._root
        yield from branch.values
        for segment in path:
            branch = branch.children.get(segment)
            if branch is None:
                return
            yield from branch.values
