import json

from sheetcalc import Error, Workbook


def test_json_round_trip_preserves_unused_names_and_rebuilds_edges():
    book = Workbook(["Source Data", "East", "West"])
    book.set("'Source Data'!A1", 4)
    book.set("'Source Data'!A2", 8)
    book.set("'Source Data'!A3", 16)
    book.define_name("Budget", "'Source Data'!A2:A1")
    book.define_name("Budget", "'Source Data'!A3", sheet="east")
    book.define_name("Spare", "'Source Data'!A1", sheet="WEST")
    book.set("East!B1", "=SUM(Budget)")
    book.set("West!B1", "=SUM(Budget)")
    book.set("West!C1", "=Pending")
    assert book.get("West!B1") == 12
    assert book.get("West!C1") is Error.NAME
    saved = json.loads(json.dumps(book.to_dict()))
    assert saved["sheets"] == ["Source Data", "East", "West"]
    assert saved["cells"]["West!B1"] == "=SUM(Budget)"

    restored = Workbook.from_dict(saved)
    assert restored.get("East!B1") == 16
    assert restored.get("West!B1") == 12
    assert restored.get("West!C1") is Error.NAME
    restored.set("West!C2", "=Spare")
    assert restored.get("West!C2") == 4
    restored.set("'Source Data'!A1", 10)
    assert sorted(restored.recalculate()) == ["West!B1", "West!C2"]
    assert restored.get("West!B1") == 18
    assert restored.get("West!C2") == 10

    restored.remove_name("BUDGET", sheet="east")
    restored.define_name("Pending", "'Source Data'!A3")
    assert restored.get("East!B1") == 18
    assert restored.get("West!C1") == 16


def test_old_snapshot_opens_and_can_acquire_names():
    book = Workbook.from_dict({
        "sheets": ["Data", "Report"],
        "cells": {"Data!A1": 5, "Report!B1": "=Data!A1+2"},
    })
    assert book.get("Report!B1") == 7
    book.define_name("Rate", "Data!A1")
    book.set("Report!B2", "=Rate+B1")
    assert book.get("Report!B2") == 12
