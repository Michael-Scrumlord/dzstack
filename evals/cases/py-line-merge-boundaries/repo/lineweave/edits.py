"""Project a branch's aligned changes into base coordinates."""

from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from difflib import SequenceMatcher

from .lines import Line, comparison_keys


@dataclass(frozen=True)
class Edit:
    """A splice against the base.

    Zero-width ranges are insertions. A splice with an empty replacement and
    a positive-width range deletes lines. Layout edits describe raw changes
    within a match under relaxed comparison and consume base coordinates.
    """

    start: int
    stop: int
    replacement: tuple[Line, ...]
    layout: bool = False

    @property
    def insertion(self) -> bool:
        return self.start == self.stop


def _layout_edits(
    start: int,
    original: tuple[Line, ...],
    revised: tuple[Line, ...],
) -> Iterator[Edit]:
    # Equal opcodes can still carry raw differences in relaxed mode. Keep
    # the matched range so the original branch text can be rendered later.
    if original != revised:
        yield Edit(start, start + len(original), revised, layout=True)


def branch_edits(
    base: tuple[Line, ...],
    branch: tuple[Line, ...],
    ignore_trailing_space: bool,
) -> tuple[Edit, ...]:
    """Return edits in the same order in which they appear in the base."""
    matcher = SequenceMatcher(
        None,
        comparison_keys(base, ignore_trailing_space),
        comparison_keys(branch, ignore_trailing_space),
        autojunk=False,
    )
    edits: list[Edit] = []
    for tag, start, stop, first, last in matcher.get_opcodes():
        revised = branch[first:last]
        if tag == "equal":
            if ignore_trailing_space:
                edits.extend(_layout_edits(start, base[start:stop], revised))
        else:
            edits.append(Edit(start, stop, revised))
    return tuple(edits)


def _consuming_changes(edits: Sequence[Edit]) -> Iterator[Edit]:
    for edit in edits:
        if not edit.layout and not edit.insertion:
            yield edit


def without_shadowed_layout(
    edits: Sequence[Edit],
    opposite: Sequence[Edit],
) -> tuple[Edit, ...]:
    """Drop layout changes superseded by substantive changes on those lines.

    Both streams are ordered by base coordinate. An insertion in the other
    stream has no base lines to supersede.
    """
    consuming = _consuming_changes(opposite)
    other = next(consuming, None)
    kept: list[Edit] = []
    for edit in edits:
        if edit.layout:
            while other is not None and other.stop <= edit.start:
                other = next(consuming, None)
            if other is not None and other.start < edit.stop:
                continue
        kept.append(edit)
    return tuple(kept)
