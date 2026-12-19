"""Physical lines and their comparison keys.

The merge operates on base line indexes, so line tokenization is shared by
alignment, conflict rendering, and selection of the marker line ending.
Unicode's other line separator characters are treated as document content.
"""

from dataclasses import dataclass
from typing import Iterable, Iterator

LineKey = tuple[str, str]


@dataclass(frozen=True)
class Line:
    """A line's content and its exact terminator."""

    content: str
    ending: str

    @property
    def text(self) -> str:
        return self.content + self.ending

    def key(self, ignore_trailing_space: bool) -> LineKey:
        content = self.content
        if ignore_trailing_space:
            content = content.rstrip(" \t")
        return content, self.ending


def _physical_lines(text: str) -> Iterator[Line]:
    start = 0
    while True:
        newline = text.find("\n", start)
        if newline == -1:
            if start < len(text):
                yield Line(text[start:], "")
            return

        if newline > start and text[newline - 1] == "\r":
            yield Line(text[start:newline - 1], "\r\n")
        else:
            yield Line(text[start:newline], "\n")
        start = newline + 1


def split_lines(text: str) -> tuple[Line, ...]:
    """Return the physical lines, with no extra line after a final LF."""
    return tuple(_physical_lines(text))


def comparison_keys(
    lines: Iterable[Line],
    ignore_trailing_space: bool,
) -> tuple[LineKey, ...]:
    return tuple(line.key(ignore_trailing_space) for line in lines)


def marker_ending(*documents: Iterable[Line]) -> str:
    """Use the first terminator in source preference order."""
    for document in documents:
        for line in document:
            if line.ending:
                return line.ending
    return "\n"
