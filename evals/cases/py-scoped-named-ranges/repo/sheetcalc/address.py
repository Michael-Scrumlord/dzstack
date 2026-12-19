"""Worksheet and cell addresses shared by the parser and workbook."""

from dataclasses import dataclass
import re

_CELL = re.compile(r"([A-Za-z]+)([1-9][0-9]*)\Z", re.ASCII)
_PLAIN_SHEET = re.compile(r"[A-Za-z_][A-Za-z0-9_]*\Z", re.ASCII)


@dataclass(frozen=True, order=True)
class Cell:
    sheet: str
    row: int
    column: int

    def label(self):
        col = self.column
        letters = []
        while col:
            col, digit = divmod(col - 1, 26)
            letters.append(chr(65 + digit))
        address = "".join(reversed(letters)) + str(self.row)
        return f"{quote_sheet(self.sheet)}!{address}"


@dataclass(frozen=True)
class Rectangle:
    """A normalized, single-sheet rectangle with inclusive endpoints."""

    first: Cell
    last: Cell

    @property
    def height(self):
        return self.last.row - self.first.row + 1

    @property
    def width(self):
        return self.last.column - self.first.column + 1

    def at(self, row, column):
        return Cell(self.first.sheet, self.first.row + row, self.first.column + column)

    def cells(self):
        for row in range(self.height):
            for column in range(self.width):
                yield self.at(row, column)

    def label(self):
        _, end = split_qualified(self.last.label())
        return f"{self.first.label()}:{end}"


def quote_sheet(sheet):
    if _PLAIN_SHEET.fullmatch(sheet):
        return sheet
    return "'" + sheet.replace("'", "''") + "'"


def split_qualified(text):
    """Split a leading worksheet from an address, leaving the address intact."""
    if text.startswith("'"):
        i = 1
        name = []
        while i < len(text):
            if text[i] != "'":
                name.append(text[i])
                i += 1
            elif text[i:i + 2] == "''":
                name.append("'")
                i += 2
            elif text[i + 1:i + 2] == "!":
                return "".join(name), text[i + 2:]
            else:
                break
        raise ValueError("invalid quoted sheet")
    sheet, separator, address = text.partition("!")
    if not separator or not _PLAIN_SHEET.fullmatch(sheet):
        raise ValueError("expected a worksheet qualifier")
    return sheet, address


class Sheets:
    def __init__(self, names):
        self._sheets = {}
        for name in names:
            if not isinstance(name, str) or not name.strip() or any(
                ord(char) < 32 for char in name
            ):
                raise ValueError("invalid worksheet name")
            if name.casefold() in self._sheets:
                raise ValueError("duplicate worksheet")
            self._sheets[name.casefold()] = name
        if not self._sheets:
            raise ValueError("at least one worksheet is required")

    def names(self):
        return tuple(self._sheets.values())

    def resolve(self, name):
        try:
            return self._sheets[name.casefold()]
        except KeyError:
            raise ValueError("unknown worksheet") from None

    def cell(self, sheet, address):
        match = _CELL.fullmatch(address)
        if not match:
            raise ValueError("invalid cell address")
        letters, row = match.groups()
        column = 0
        for letter in letters.upper():
            column = column * 26 + ord(letter) - 64
        return Cell(self.resolve(sheet), int(row), column)

    def reference(self, sheet, start, end=None):
        left = self.cell(sheet, start)
        if end is None:
            return left
        right = self.cell(sheet, end)
        return Rectangle(
            Cell(left.sheet, min(left.row, right.row), min(left.column, right.column)),
            Cell(left.sheet, max(left.row, right.row), max(left.column, right.column)),
        )

    def qualified_cell(self, address):
        sheet, coordinate = split_qualified(address)
        return self.cell(sheet, coordinate)
