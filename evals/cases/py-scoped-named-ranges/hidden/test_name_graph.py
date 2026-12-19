from sheetcalc import Error, Workbook


def test_warm_workbook_rebinds_unresolved_shadowed_and_removed_names():
    book = Workbook(["Data", "East", "West"])
    book.set("Data!A1", 5)
    book.set("Data!A2", 8)
    book.set("East!B1", "=Units")
    book.set("West!B1", "=Units")
    book.set("West!B2", "=IFERROR(East!B1,100)+IFERROR(B1,0)")
    assert book.get("West!B2") == 100

    book.define_name("Units", "Data!A1")
    assert book.get("West!B2") == 10
    book.define_name("units", "Data!A2", sheet="east")
    assert book.get("East!B1") == 8
    assert book.get("West!B1") == 5
    assert book.get("West!B2") == 13

    book.remove_name("UNITS")
    assert book.get("East!B1") == 8
    assert book.get("West!B1") is Error.NAME
    assert book.get("West!B2") == 8
    book.define_name("uNiTs", "Data!A1")
    book.remove_name("Units", sheet="EAST")
    book.set("Data!A1", 11)
    assert book.get("West!B2") == 22


def test_retarget_tracks_rectangle_from_blanks_and_drops_old_edges():
    book = Workbook(["Data", "Report"])
    book.set("Data!B2", 2)
    book.set("Data!B3", 3)
    book.set("Data!C2", 14)
    book.define_name("Region", "Data!B2:B3")
    book.set("Report!C1", "=SUM(Region)+Data!B2")
    book.set("Report!D1", "=C1*2")
    assert book.get("Report!D1") == 14

    book.define_name("REGION", "Data!D3:C2")
    assert book.get("Report!D1") == 32
    book.set("Data!B3", 7)
    assert book.recalculate() == []
    book.set("Data!D3", "=3")
    book.set("Data!B2", 4)
    report = book.recalculate()
    assert report == ["Data!D3", "Report!C1", "Report!D1"]
    assert book.get("Report!D1") == 42
    book.set("Data!D3", None)
    assert book.get("Report!D1") == 36


def test_name_edits_create_and_break_cross_sheet_cycles():
    book = Workbook(["West", "East", "Rates"])
    book.set("Rates!A1", 5)
    book.define_name("Rate", "Rates!A1")
    book.set("East!B1", "=Rate+1")
    book.set("West!C1", "=East!B1+2")
    book.set("West!C2", "=IFERROR(C1,90)")
    assert book.get("West!C2") == 8

    book.define_name("Rate", "West!C1", sheet="East")
    assert book.get("East!B1") is Error.CYCLE
    assert book.get("West!C1") is Error.CYCLE
    assert book.get("West!C2") == 90

    book.remove_name("Rate", sheet="East")
    assert book.get("East!B1") == 6
    assert book.get("West!C1") == 8
    assert book.get("West!C2") == 8

    book.define_name("Rate", "West!C1")
    assert book.get("West!C2") == 90
    book.set("West!C1", 19)
    assert book.get("East!B1") == 20
    assert book.get("West!C2") == 19


def test_static_cycles_include_skipped_branches_and_rectangle_positions():
    book = Workbook()
    book.set("Sheet1!A1", "=IF(TRUE,4,Unused)")
    book.set("Sheet1!B1", "=INDEX(Items,1,1)")
    book.set("Sheet1!C1", 12)
    book.define_name("Unused", "Sheet1!A1")
    book.define_name("Items", "Sheet1!B1:C1")
    assert book.get("Sheet1!A1") is Error.CYCLE
    assert book.get("Sheet1!B1") is Error.CYCLE

    book.define_name("Items", "Sheet1!C1:C2")
    book.remove_name("Unused")
    assert book.get("Sheet1!A1") == 4
    assert book.get("Sheet1!B1") == 12


def test_static_reference_in_unselected_index_position_can_create_cycle():
    book = Workbook()
    book.set("Sheet1!A1", 12)
    book.set("Sheet1!A2", "=B1")
    book.set("Sheet1!B1", "=INDEX(Items,1,1)")
    book.define_name("Items", "Sheet1!A1:A2")
    assert book.get("Sheet1!A2") is Error.CYCLE
    assert book.get("Sheet1!B1") is Error.CYCLE
    book.define_name("Items", "Sheet1!A1:A1")
    assert book.get("Sheet1!A2") == 12
    assert book.get("Sheet1!B1") == 12
