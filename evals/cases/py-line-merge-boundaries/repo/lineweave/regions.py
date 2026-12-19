"""Group edits into regions and project either side of a region.

Regions give the renderer disjoint pieces of the base, including zero-width
pieces for standalone insertions. We retain both lists of edits because
rendering only the replacements would lose unedited lines inside a region.
"""

from collections.abc import Iterator, Sequence
from dataclasses import dataclass, field
from heapq import merge

from .edits import Edit
from .lines import Line


@dataclass(frozen=True)
class _BranchEdit:
    edit: Edit
    local: bool

    @property
    def order(self) -> tuple[int, int]:
        # An insertion at the start of a consuming edit is applied first.
        return self.edit.start, self.edit.stop


@dataclass
class Region:
    start: int
    stop: int
    local: list[Edit] = field(default_factory=list)
    incoming: list[Edit] = field(default_factory=list)

    @classmethod
    def with_edit(cls, tagged: _BranchEdit) -> "Region":
        region = cls(tagged.edit.start, tagged.edit.stop)
        region.add(tagged)
        return region

    def add(self, tagged: _BranchEdit) -> None:
        side = self.local if tagged.local else self.incoming
        side.append(tagged.edit)
        self.stop = max(self.stop, tagged.edit.stop)

    def intersects(self, edit: Edit) -> bool:
        return edit.start <= self.stop

    def project(
        self,
        base: Sequence[Line],
        edits: Sequence[Edit],
    ) -> tuple[Line, ...]:
        """Apply one side's splices, copying the gaps from the base."""
        cursor = self.start
        lines: list[Line] = []
        for edit in edits:
            lines.extend(base[cursor:edit.start])
            lines.extend(edit.replacement)
            cursor = edit.stop
        lines.extend(base[cursor:self.stop])
        return tuple(lines)


def regions(
    local: Sequence[Edit],
    incoming: Sequence[Edit],
) -> Iterator[Region]:
    """Coalesce intersecting edits in base order.

    Once the stream reaches an edit independent of the active region, later
    edits cannot bridge back to that region. Sorting a shared start by stop
    puts point edits first and breaks ties between insertions consistently.
    """
    ordered = merge(
        (_BranchEdit(edit, local=True) for edit in local),
        (_BranchEdit(edit, local=False) for edit in incoming),
        key=lambda tagged: tagged.order,
    )
    active: Region | None = None
    for tagged in ordered:
        if active is not None and active.intersects(tagged.edit):
            active.add(tagged)
        else:
            if active is not None:
                yield active
            active = Region.with_edit(tagged)
    if active is not None:
        yield active
