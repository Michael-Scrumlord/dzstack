"""Formula error values and the scalar conversion rules."""

from dataclasses import dataclass
from enum import Enum
import operator

from .address import Rectangle


class Error(str, Enum):
    PARSE = "#PARSE!"
    NAME = "#NAME?"
    REF = "#REF!"
    VALUE = "#VALUE!"
    DIV_ZERO = "#DIV/0!"
    CYCLE = "#CYCLE!"

    def __str__(self):
        return self.value


@dataclass(frozen=True)
class RangeValue:
    rectangle: Rectangle
    read: object

    def values(self):
        for cell in self.rectangle.cells():
            yield self.read(cell)

    def at(self, row, column):
        return self.read(self.rectangle.at(row, column))


def is_number(value):
    return type(value) in (int, float)


def scalar(value):
    if isinstance(value, RangeValue):
        return Error.VALUE
    return value


def number(value):
    value = scalar(value)
    if isinstance(value, Error):
        return value
    if value is None:
        return 0
    if is_number(value):
        return value
    return Error.VALUE


_ARITHMETIC = {
    "+": operator.add,
    "-": operator.sub,
    "*": operator.mul,
    "/": operator.truediv,
}

_COMPARISONS = {
    "=": operator.eq,
    "<>": operator.ne,
    "<": operator.lt,
    ">": operator.gt,
    "<=": operator.le,
    ">=": operator.ge,
}


def unary(operator_name, value):
    value = number(value)
    if isinstance(value, Error):
        return value
    return value if operator_name == "+" else -value


def binary(operator_name, left, right):
    if operator_name in _ARITHMETIC:
        left, right = number(left), number(right)
    else:
        left, right = scalar(left), scalar(right)
    if isinstance(left, Error):
        return left
    if isinstance(right, Error):
        return right
    if operator_name in _COMPARISONS:
        try:
            return _COMPARISONS[operator_name](left, right)
        except TypeError:
            return Error.VALUE
    if operator_name == "/" and right == 0:
        return Error.DIV_ZERO
    return _ARITHMETIC[operator_name](left, right)
