"""Merge options and the public result type."""

from dataclasses import dataclass
from enum import Enum


class ConflictStyle(str, Enum):
    """Select which versions to show in a marked conflict."""

    MERGE = "merge"
    DIFF3 = "diff3"


@dataclass(frozen=True)
class MarkerLabels:
    """Labels identify the source of each arm in a marked conflict."""

    local: str = "LOCAL"
    base: str = "BASE"
    incoming: str = "INCOMING"

    def __post_init__(self) -> None:
        for label in (self.local, self.base, self.incoming):
            if not label or "\r" in label or "\n" in label:
                raise ValueError("marker labels must be nonempty and fit on one line")


@dataclass(frozen=True)
class MergeResult:
    """The rendered document and the number of regions needing resolution."""

    text: str
    conflicts: int
