"""Write clean and conflicted text through the same line-aware buffer."""

from collections.abc import Iterable, Sequence

from .lines import Line
from .model import ConflictStyle, MarkerLabels


class MergeOutput:
    """An output buffer that normalizes only the synthetic marker lines."""

    def __init__(
        self,
        ending: str,
        style: ConflictStyle,
        labels: MarkerLabels,
    ) -> None:
        self._chunks: list[str] = []
        self._after_unterminated = False
        self._ending = ending
        self._style = style
        self._labels = labels
        self.conflicts = 0

    def write_lines(self, lines: Iterable[Line]) -> None:
        for line in lines:
            self._chunks.append(line.text)
            self._after_unterminated = not line.ending

    def _marker(self, marker: str) -> None:
        # The preceding arm may include an unterminated line. Markers must
        # start on a fresh line so readers can locate the conflict.
        if self._after_unterminated:
            self._chunks.append(self._ending)
        self._chunks.append(marker + self._ending)
        self._after_unterminated = False

    def write_conflict(
        self,
        local: Sequence[Line],
        base: Sequence[Line],
        incoming: Sequence[Line],
    ) -> None:
        self.conflicts += 1
        self._marker(f"<<<<<<< {self._labels.local}")
        self.write_lines(local)
        if self._style == ConflictStyle.DIFF3:
            self._marker(f"||||||| {self._labels.base}")
            self.write_lines(base)
        self._marker("=======")
        self.write_lines(incoming)
        self._marker(f">>>>>>> {self._labels.incoming}")

    def text(self) -> str:
        return "".join(self._chunks)
