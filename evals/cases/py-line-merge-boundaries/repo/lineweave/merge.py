"""Coordinate alignment, region resolution, and output rendering."""

from .edits import branch_edits, without_shadowed_layout
from .lines import Line, comparison_keys, marker_ending, split_lines
from .markers import MergeOutput
from .model import ConflictStyle, MarkerLabels, MergeResult
from .regions import Region, regions


def _write_region(
    output: MergeOutput,
    region: Region,
    base: tuple[Line, ...],
    ignore_trailing_space: bool,
) -> None:
    if not region.local:
        output.write_lines(region.project(base, region.incoming))
        return
    if not region.incoming:
        output.write_lines(region.project(base, region.local))
        return

    local = region.project(base, region.local)
    incoming = region.project(base, region.incoming)
    if comparison_keys(local, ignore_trailing_space) == comparison_keys(
        incoming, ignore_trailing_space
    ):
        # Use the local spelling and endings when both sides agree.
        output.write_lines(local)
    else:
        output.write_conflict(local, base[region.start:region.stop], incoming)


def merge(
    base: str,
    local: str,
    incoming: str,
    *,
    ignore_trailing_space: bool = False,
    style: str = "merge",
    labels: MarkerLabels | None = None,
) -> MergeResult:
    """Merge documents against a shared base and render any conflicts."""
    conflict_style = ConflictStyle(style)
    labels = labels if labels is not None else MarkerLabels()
    base_lines = split_lines(base)
    local_lines = split_lines(local)
    incoming_lines = split_lines(incoming)

    local_edits = branch_edits(base_lines, local_lines, ignore_trailing_space)
    incoming_edits = branch_edits(base_lines, incoming_lines, ignore_trailing_space)
    output = MergeOutput(
        marker_ending(base_lines, local_lines, incoming_lines),
        conflict_style,
        labels,
    )
    cursor = 0
    for region in regions(
        without_shadowed_layout(local_edits, incoming_edits),
        without_shadowed_layout(incoming_edits, local_edits),
    ):
        output.write_lines(base_lines[cursor:region.start])
        _write_region(output, region, base_lines, ignore_trailing_space)
        cursor = region.stop
    output.write_lines(base_lines[cursor:])
    return MergeResult(text=output.text(), conflicts=output.conflicts)
