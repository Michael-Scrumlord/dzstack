"""Built-in formula functions. Arguments are evaluated through a callback."""

from .values import Error, RangeValue, is_number, scalar


def _aggregate(arguments, evaluate, count):
    result = 0
    for argument in arguments:
        value = evaluate(argument)
        values = value.values() if isinstance(value, RangeValue) else (value,)
        for item in values:
            if isinstance(item, Error):
                return item
            if is_number(item):
                result += 1 if count else item
    return result


def _if(arguments, evaluate):
    if len(arguments) != 3:
        return Error.VALUE
    condition = scalar(evaluate(arguments[0]))
    if isinstance(condition, Error):
        return condition
    return evaluate(arguments[1] if condition else arguments[2])


def _iferror(arguments, evaluate):
    if len(arguments) != 2:
        return Error.VALUE
    value = evaluate(arguments[0])
    if isinstance(value, Error):
        return evaluate(arguments[1])
    return value


def _index(arguments, evaluate):
    if len(arguments) != 3:
        return Error.VALUE
    source = evaluate(arguments[0])
    if isinstance(source, Error):
        return source
    row = scalar(evaluate(arguments[1]))
    column = scalar(evaluate(arguments[2]))
    if isinstance(row, Error):
        return row
    if isinstance(column, Error):
        return column
    if type(row) is not int or type(column) is not int:
        return Error.VALUE
    if isinstance(source, RangeValue):
        if 1 <= row <= source.rectangle.height and 1 <= column <= source.rectangle.width:
            return source.at(row - 1, column - 1)
    elif row == 1 and column == 1:
        return source
    return Error.REF


def call(name, arguments, evaluate):
    if name == "SUM":
        return _aggregate(arguments, evaluate, count=False)
    if name == "COUNT":
        return _aggregate(arguments, evaluate, count=True)
    if name == "IF":
        return _if(arguments, evaluate)
    if name == "IFERROR":
        return _iferror(arguments, evaluate)
    if name == "INDEX":
        return _index(arguments, evaluate)
    return Error.NAME
