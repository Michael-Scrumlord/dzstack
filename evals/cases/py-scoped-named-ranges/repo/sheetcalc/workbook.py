"""The workbook owns formula text, the dependency graph and the value cache."""

from . import functions, syntax
from .address import Rectangle, Sheets
from .graph import Dependencies
from .values import Error, RangeValue, binary, scalar, unary


class Workbook:
    def __init__(self, sheets=("Sheet1",)):
        self._sheets = Sheets(sheets)
        self._raw = {}
        self._formulas = {}
        self._values = {}
        self._graph = Dependencies()
        self._dirty = set()

    @property
    def sheets(self):
        return self._sheets.names()

    def set(self, address, value):
        """Store a scalar or a formula. None clears the cell."""
        cell = self._sheets.qualified_cell(address)
        if value is not None and type(value) not in (str, int, float, bool):
            raise ValueError("expected a scalar or formula")
        old = self._raw.get(cell)
        if type(old) is type(value) and old == value:
            return
        if value is None:
            self._raw.pop(cell, None)
        else:
            self._raw[cell] = value

        # Invalidate the former graph as well. A formula edit can break a cycle.
        affected = self._graph.downstream((cell,))
        if isinstance(value, str) and value.startswith("="):
            try:
                expression = syntax.parse(value[1:])
            except syntax.ParseError:
                expression = syntax.Literal(Error.PARSE)
            self._formulas[cell] = expression
            self._graph.replace(cell, self._dependencies(cell, expression))
        else:
            self._formulas.pop(cell, None)
            self._graph.replace(cell, set())
            self._values.pop(cell, None)
        self._dirty.update(affected | self._graph.downstream((cell,)))

    def _reference(self, origin, reference):
        sheet = origin.sheet if reference.sheet is None else reference.sheet
        try:
            return self._sheets.reference(sheet, reference.start, reference.end)
        except ValueError:
            return Error.REF

    def _dependencies(self, cell, expression):
        inputs = set()
        for reference in syntax.references(expression):
            target = self._reference(cell, reference)
            if isinstance(target, Rectangle):
                inputs.update(target.cells())
            elif not isinstance(target, Error):
                inputs.add(target)
        return inputs

    def _read(self, cell):
        if cell in self._formulas:
            return self._values[cell]
        return self._raw.get(cell)

    def _evaluate(self, cell, expression):
        def evaluate(node):
            return self._evaluate(cell, node)

        if isinstance(expression, syntax.Literal):
            return expression.value
        if isinstance(expression, syntax.Reference):
            target = self._reference(cell, expression)
            if isinstance(target, Rectangle):
                return RangeValue(target, self._read)
            if isinstance(target, Error):
                return target
            return self._read(target)
        if isinstance(expression, syntax.Unary):
            return unary(expression.operator, evaluate(expression.operand))
        if isinstance(expression, syntax.Binary):
            return binary(expression.operator, evaluate(expression.left), evaluate(expression.right))
        if isinstance(expression, syntax.Call):
            return functions.call(expression.name, expression.arguments, evaluate)
        raise TypeError("unexpected expression")

    def recalculate(self):
        """Refresh dirty formulas, returning their qualified addresses once each."""
        pending = self._dirty & self._formulas.keys()
        order, cycles = self._graph.schedule(pending)
        for cell in cycles:
            self._values[cell] = Error.CYCLE
        for cell in order:
            if cell not in cycles:
                self._values[cell] = scalar(self._evaluate(cell, self._formulas[cell]))
        self._dirty.clear()
        return [cell.label() for cell in order]

    def get(self, address):
        cell = self._sheets.qualified_cell(address)
        self.recalculate()
        return self._read(cell)

    def to_dict(self):
        """Return the raw workbook in the portable snapshot format."""
        from .snapshot import dump

        return dump(self.sheets, self._raw)

    @classmethod
    def from_dict(cls, snapshot):
        from .snapshot import load

        return load(cls, snapshot)
