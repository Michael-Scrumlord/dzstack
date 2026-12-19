"""JSON-compatible snapshots. Computed values are rebuilt on demand."""


def dump(sheets, raw):
    cells = {}
    for cell, value in sorted(raw.items()):
        cells[cell.label()] = value
    return {"sheets": list(sheets), "cells": cells}


def load(workbook_class, snapshot):
    if not isinstance(snapshot, dict):
        raise ValueError("expected a workbook object")
    sheets = snapshot.get("sheets")
    cells = snapshot.get("cells")
    if not isinstance(sheets, list) or not isinstance(cells, dict):
        raise ValueError("expected a worksheet list and cell mapping")
    book = workbook_class(sheets)
    for address, value in cells.items():
        if not isinstance(address, str):
            raise ValueError("expected a qualified cell address")
        book.set(address, value)
    return book
