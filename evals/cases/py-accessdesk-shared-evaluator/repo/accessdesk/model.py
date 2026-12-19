"""Policy records and the results returned to AccessDesk callers."""

from dataclasses import dataclass

from .paths import ResourcePath


@dataclass(frozen=True, slots=True)
class Rule:
    id: str
    effect: str
    action: str
    scope: ResourcePath
    terminal: bool


@dataclass(frozen=True, slots=True)
class Role:
    name: str
    parents: tuple[str, ...]
    rules: tuple[Rule, ...]


@dataclass(frozen=True, slots=True)
class Binding:
    subject: str
    role: str
    scope: ResourcePath


@dataclass(frozen=True, slots=True)
class Match:
    """A matching rule and the deepest scope at which it applied."""

    rule_id: str
    effect: str
    scope: str
    action: str
    terminal: bool


@dataclass(frozen=True, slots=True)
class Decision:
    allowed: bool
    winner: str | None
    matches: tuple[Match, ...]


@dataclass(frozen=True, slots=True)
class CacheInfo:
    hits: int
    misses: int
    size: int
    capacity: int
