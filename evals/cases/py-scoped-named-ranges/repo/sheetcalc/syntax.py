"""Tokenize and parse a formula without consulting the current cell values."""

from dataclasses import dataclass
import re


class ParseError(ValueError):
    pass


@dataclass(frozen=True)
class Literal:
    value: object


@dataclass(frozen=True)
class Reference:
    sheet: str | None
    start: str
    end: str | None = None


@dataclass(frozen=True)
class Unary:
    operator: str
    operand: object


@dataclass(frozen=True)
class Binary:
    operator: str
    left: object
    right: object


@dataclass(frozen=True)
class Call:
    name: str
    arguments: tuple


@dataclass(frozen=True)
class Token:
    kind: str
    text: str


_TOKENS = re.compile(
    r'(?P<space>\s+)|(?P<number>(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+))'
    r'|(?P<string>"(?:[^"]|"")*")|(?P<sheet>\'(?:[^\']|\'\')*\')'
    r'|(?P<word>[A-Za-z_][A-Za-z0-9_]*)|(?P<symbol><=|>=|<>|[+*/(),:!<>=-])'
)
_CELL_SHAPE = re.compile(r"[A-Za-z]+[0-9]+\Z")
_PRECEDENCE = {"=": 1, "<>": 1, "<": 1, ">": 1, "<=": 1, ">=": 1,
               "+": 2, "-": 2, "*": 3, "/": 3}


def tokenize(source):
    i = 0
    while i < len(source):
        match = _TOKENS.match(source, i)
        if match is None:
            raise ParseError("unexpected character")
        i = match.end()
        kind = match.lastgroup
        if kind != "space":
            yield Token(kind, match.group())
    yield Token("eof", "")


class Parser:
    def __init__(self, source):
        self.tokens = iter(tokenize(source))
        self.current = next(self.tokens)

    def take(self):
        token = self.current
        if token.kind != "eof":
            self.current = next(self.tokens)
        return token

    def accept(self, symbol):
        if self.current.kind == "symbol" and self.current.text == symbol:
            self.take()
            return True
        return False

    def expect(self, symbol):
        if not self.accept(symbol):
            raise ParseError(f"expected {symbol}")

    def coordinate(self):
        token = self.take()
        if token.kind != "word" or not _CELL_SHAPE.fullmatch(token.text):
            raise ParseError("expected a cell coordinate")
        return token.text

    def reference(self, sheet, start):
        end = self.coordinate() if self.accept(":") else None
        return Reference(sheet, start, end)

    def call(self, word):
        arguments = []
        if not self.accept(")"):
            while True:
                arguments.append(self.expression())
                if self.accept(")"):
                    break
                self.expect(",")
        return Call(word.upper(), tuple(arguments))

    def atom(self):
        token = self.take()
        if token.kind == "symbol":
            if token.text == "(":
                value = self.expression()
                self.expect(")")
                return value
            if token.text in ("+", "-"):
                return Unary(token.text, self.atom())
        if token.kind == "number":
            return Literal(float(token.text) if "." in token.text else int(token.text))
        if token.kind == "string":
            return Literal(token.text[1:-1].replace('""', '"'))
        if token.kind == "sheet":
            self.expect("!")
            return self.reference(token.text[1:-1].replace("''", "'"), self.coordinate())
        if token.kind == "word":
            word = token.text
            if self.accept("!"):
                return self.reference(word, self.coordinate())
            if self.accept("("):
                return self.call(word)
            if _CELL_SHAPE.fullmatch(word):
                return self.reference(None, word)
            if word.upper() in ("TRUE", "FALSE"):
                return Literal(word.upper() == "TRUE")
        raise ParseError("expected an expression")

    def expression(self, minimum=1):
        left = self.atom()
        while self.current.kind == "symbol":
            precedence = _PRECEDENCE.get(self.current.text, 0)
            if precedence < minimum:
                break
            operator = self.take().text
            right = self.expression(precedence + 1)
            left = Binary(operator, left, right)
        return left


def parse(source):
    parser = Parser(source)
    expression = parser.expression()
    if parser.current.kind != "eof":
        raise ParseError("unexpected trailing input")
    return expression


def references(expression):
    """Walk every branch, including branches a lazy function may skip."""
    if isinstance(expression, Reference):
        yield expression
    elif isinstance(expression, Unary):
        yield from references(expression.operand)
    elif isinstance(expression, Binary):
        yield from references(expression.left)
        yield from references(expression.right)
    elif isinstance(expression, Call):
        for argument in expression.arguments:
            yield from references(argument)
