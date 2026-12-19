import pytest

from sheetcalc import Error, Workbook


def test_binding_is_case_insensitive_and_relative_to_formula_worksheet():
    book = Workbook(["Source Data", "North", "South"])
    book.set("'Source Data'!A1", 7)
    book.set("'Source Data'!A2", 19)
    book.define_name("Tax_Rate", "'source data'!a1")
    book.define_name("tAX_rATE", "'Source Data'!A2", sheet="nORTH")
    book.set("North!B1", "=TaX_RaTe * 2")
    book.set("South!B1", "=Tax_Rate + North!B1")
    book.set("South!B2", '="Tax_Rate"')
    assert book.get("North!B1") == 38
    assert book.get("South!B1") == 45
    assert book.get("South!B2") == "Tax_Rate"

    book.define_name("SUM", "'Source Data'!A1")
    book.set("South!B3", "=SUM + SuM(SUM,3)")
    assert book.get("South!B3") == 17


def test_rectangles_preserve_shape_position_and_selective_errors():
    book = Workbook(["April's budget", "Summary"])
    book.set("'April''s budget'!B2", 11)
    book.set("'April''s budget'!C2", "memo")
    book.set("'April''s budget'!B3", 14)
    book.set("'April''s budget'!C3", True)
    book.define_name("Entries", " 'april''s budget' ! c3 : b2 ")
    book.define_name("OneCell", "'April''s budget'!B2")
    book.define_name("OneBox", "'April''s budget'!B2:B2")
    book.set("Summary!A1", "=SUM(Entries,COUNT(Entries))")
    book.set("Summary!A2", "=OneCell+1")
    book.set("Summary!A3", "=OneBox+1")
    book.set("Summary!A4", "=Entries")
    book.set("Summary!A5", "=INDEX(IF(TRUE,Entries,Missing),2,1)")
    book.set("Summary!A6", "=INDEX(Entries,1,3)")
    book.set("Summary!A7", "=SUM(IFERROR(Missing,OneBox))")
    assert [book.get(f"Summary!A{i}") for i in range(1, 8)] == [
        27, 12, Error.VALUE, Error.VALUE, 14, Error.REF, 11,
    ]

    book.set("'April''s budget'!C2", "=1/0")
    assert book.get("Summary!A1") is Error.DIV_ZERO
    assert book.get("Summary!A5") == 14
    book.set("'April''s budget'!B2", "=NoSuchFunction()")
    assert book.get("Summary!A1") is Error.NAME


def test_missing_is_a_lazy_formula_error_and_qualified_names_are_invalid():
    book = Workbook()
    book.define_name("Limit", "Sheet1!C1")
    book.set("Sheet1!A1", "=NoSuchName+2")
    book.set("Sheet1!A2", "=IF(FALSE,NoSuchName,4)")
    book.set("Sheet1!A3", "=IFERROR(NoSuchName,8)")
    book.set("Sheet1!A4", "=Sheet1!Limit")
    book.set("Sheet1!A5", "=Limit:C2")
    book.set("Sheet1!A6", "=Limit+2")
    assert book.get("Sheet1!A1") is Error.NAME
    assert book.get("Sheet1!A2") == 4
    assert book.get("Sheet1!A3") == 8
    assert book.get("Sheet1!A4") is Error.PARSE
    assert book.get("Sheet1!A5") is Error.PARSE
    assert book.get("Sheet1!A6") == 2


@pytest.mark.parametrize(("name", "target", "sheet"), [
    ("a01", "Sheet1!B1", None),
    ("B0", "Sheet1!B1", None),
    ("A1", "Sheet1!B1", None),
    ("fAlSe", "Sheet1!B1", None),
    ("TRUE", "Sheet1!B1", None),
    ("Monthly rate", "Sheet1!B1", None),
    ("Åverage", "Sheet1!B1", None),
    ("1Budget", "Sheet1!B1", None),
    ("Budget", "B1", None),
    ("Budget", "Sheet1!B0", None),
    ("Budget", "Unknown!B1", None),
    ("Budget", "Sheet1!B1:Sheet1!B2", None),
    ("Budget", "Sheet1!B1+3", None),
    ("Budget", "OtherName", None),
    ("Budget", "Sheet1!B1", "Unknown"),
])
def test_invalid_definition_is_atomic(name, target, sheet):
    book = Workbook()
    book.set("Sheet1!C1", 4)
    book.set("Sheet1!B1", 35)
    book.define_name("Budget", "Sheet1!C1")
    book.set("Sheet1!A1", "=Budget")
    assert book.get("Sheet1!A1") == 4
    with pytest.raises(ValueError):
        book.define_name(name, target, sheet=sheet)
    assert book.recalculate() == []
    assert book.get("Sheet1!A1") == 4


def test_removal_validates_both_name_and_scope():
    book = Workbook()
    book.set("Sheet1!B1", 6)
    book.define_name("Quota", "Sheet1!B1")
    book.set("Sheet1!A1", "=Quota")
    assert book.get("Sheet1!A1") == 6
    with pytest.raises(ValueError):
        book.remove_name("TRUE")
    with pytest.raises(ValueError):
        book.remove_name("Quota", sheet="Unknown")
    book.remove_name("unused", sheet="sheet1")
    assert book.recalculate() == []
    assert book.get("Sheet1!A1") == 6
