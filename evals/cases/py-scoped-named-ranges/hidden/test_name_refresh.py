from sheetcalc import Workbook


def test_only_changed_effective_bindings_and_their_dependents_refresh():
    book = Workbook(["Data", "East", "West"])
    for row, value in enumerate([4, 4, 7], start=1):
        book.set(f"Data!A{row}", value)
    book.define_name("Units", "Data!A1")
    book.define_name("Units", "Data!A3", sheet="East")
    book.set("East!B1", "=Units")
    book.set("West!B1", "=Units")
    book.set("East!B2", "=West!B1+1")
    book.set("West!B2", "=IF(TRUE,17,Units)")
    book.set("West!B3", '="Units"')
    book.set("West!B4", "=SUM(1)")
    assert book.get("West!B1") == 4

    book.define_name("Units", "Data!A2")
    refreshed = book.recalculate()
    assert sorted(refreshed) == ["East!B2", "West!B1", "West!B2"]
    assert refreshed.index("West!B1") < refreshed.index("East!B2")
    assert book.get("West!B1") == 4

    book.define_name("UNITS", "data!a2", sheet="west")
    book.remove_name("Units", sheet="West")
    book.define_name("Another", "Data!A3")
    book.remove_name("Missing")
    assert book.recalculate() == []

    book.remove_name("Units", sheet="East")
    assert book.recalculate() == ["East!B1"]
    assert book.get("East!B1") == 4


def test_target_equivalence_normalizes_rectangles_but_preserves_shape():
    book = Workbook()
    book.set("Sheet1!A1", 3)
    book.define_name("Box", "Sheet1!B2:A1")
    book.set("Sheet1!C1", "=SUM(Box)")
    assert book.get("Sheet1!C1") == 3
    book.define_name("boX", "sheet1!a1:b2")
    assert book.recalculate() == []
    book.define_name("Box", "Sheet1!A1:A1")
    assert book.recalculate() == ["Sheet1!C1"]
    book.define_name("Box", "Sheet1!A1")
    assert book.recalculate() == ["Sheet1!C1"]


def test_missing_names_in_lazy_branches_and_edited_formulas():
    book = Workbook()
    book.set("Sheet1!A1", "=IF(TRUE,3,Waiting)")
    book.set("Sheet1!A2", "=IFERROR(A1,12)")
    book.set("Sheet1!B1", 16)
    assert book.get("Sheet1!A2") == 3

    book.define_name("Waiting", "Sheet1!B1")
    assert book.recalculate() == ["Sheet1!A1", "Sheet1!A2"]
    book.set("Sheet1!B1", 18)
    assert book.recalculate() == ["Sheet1!A1", "Sheet1!A2"]

    book.set("Sheet1!A1", "=Ready")
    book.recalculate()
    book.remove_name("Waiting")
    assert book.recalculate() == []
    book.define_name("Ready", "Sheet1!B1")
    assert book.recalculate() == ["Sheet1!A1", "Sheet1!A2"]
    assert book.get("Sheet1!A2") == 18

    book.set("Sheet1!A1", 5)
    assert book.recalculate() == ["Sheet1!A2"]
    book.remove_name("Ready")
    assert book.recalculate() == []
