from sheetcalc import Error, Workbook


def test_incremental_refresh_reports_only_affected_formulas():
    book = Workbook(["Inputs", "Totals"])
    book.set("Inputs!A1", 2)
    book.set("Totals!A1", "=Inputs!A1*4")
    book.set("Totals!B1", "=A1+1")
    book.set("Totals!C1", "=4")
    assert set(book.recalculate()) == {"Totals!A1", "Totals!B1", "Totals!C1"}
    book.set("Inputs!A1", 3)
    assert book.recalculate() == ["Totals!A1", "Totals!B1"]
    assert book.get("Totals!B1") == 13
    assert book.recalculate() == []


def test_clear_input_and_overwrite_formula():
    book = Workbook()
    book.set("Sheet1!A1", 8)
    book.set("Sheet1!B1", "=A1/2")
    book.set("Sheet1!C1", "=B1+1")
    assert book.get("Sheet1!C1") == 5
    book.set("Sheet1!A1", None)
    assert book.get("Sheet1!C1") == 1
    book.set("Sheet1!B1", 20)
    assert book.recalculate() == ["Sheet1!C1"]
    book.set("Sheet1!A1", 10)
    assert book.recalculate() == []
    assert book.get("Sheet1!C1") == 21


def test_cycle_members_and_repair():
    book = Workbook(["North", "South"])
    book.set("North!A1", "=1+South!A1")
    book.set("South!A1", "=North!A1")
    book.set("North!B1", "=IFERROR(A1,99)")
    assert book.get("North!A1") == Error.CYCLE
    assert book.get("South!A1") == Error.CYCLE
    assert book.get("North!B1") == 99
    book.set("South!A1", 3)
    assert book.get("North!B1") == 4


def test_quoted_sheet_and_canonical_labels():
    book = Workbook(["April's budget", "Summary"])
    book.set("'april''s budget'!aa2", "=21")
    book.set("summary!a1", "='APRIL''S BUDGET'!AA2*2")
    assert book.recalculate() == ["'April''s budget'!AA2", "Summary!A1"]
    assert book.get("Summary!A1") == 42


def test_snapshot_contains_raw_cells_and_rebuilds_results():
    original = Workbook()
    original.set("Sheet1!A1", 2)
    original.set("Sheet1!B1", "=A1+9")
    assert original.get("Sheet1!B1") == 11
    saved = original.to_dict()
    assert saved["sheets"] == ["Sheet1"]
    assert saved["cells"] == {"Sheet1!A1": 2, "Sheet1!B1": "=A1+9"}
    restored = Workbook.from_dict(saved)
    restored.set("Sheet1!A1", 5)
    assert restored.get("Sheet1!B1") == 14
