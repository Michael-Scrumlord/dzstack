import pytest

from sheetcalc import Error, Workbook


@pytest.mark.parametrize(("formula", "expected"), [
    ("=1+2*3", 7),
    ("=-(1+2)*3", -9),
    ('=IF(3>=2,"paid","open")', "paid"),
    ('="memo ""March"""', 'memo "March"'),
    ("=1/0", Error.DIV_ZERO),
    ("=Missing!X2", Error.REF),
    ("=A0", Error.REF),
    ("=Mystery(2)", Error.NAME),
    ("=1 +", Error.PARSE),
    ("=IF(FALSE, Missing!A1, 20)", 20),
    ("=IFERROR(Missing!A1, 30)", 30),
])
def test_scalar_formulas(formula, expected):
    book = Workbook()
    book.set("Sheet1!B1", formula)
    assert book.get("Sheet1!B1") == expected


def test_ranges_keep_shape_and_read_in_row_order():
    book = Workbook()
    for address, value in {"A1": 4, "B1": "memo", "A2": True, "B2": 12}.items():
        book.set(f"Sheet1!{address}", value)
    book.set("Sheet1!D1", "=SUM(B2:A1)")
    book.set("Sheet1!D2", "=COUNT(B2:A1)")
    book.set("Sheet1!D3", "=INDEX(B2:A1, 2, 2)")
    book.set("Sheet1!D4", "=A1:A1")
    assert [book.get(f"Sheet1!D{n}") for n in range(1, 5)] == [16, 2, 12, Error.VALUE]


def test_index_ignores_unselected_errors_but_tracks_unselected_cells():
    book = Workbook()
    book.set("Sheet1!A1", "=1/0")
    book.set("Sheet1!B1", 7)
    book.set("Sheet1!C1", "=INDEX(A1:B1,1,2)")
    assert book.get("Sheet1!C1") == 7
    book.set("Sheet1!A1", 12)
    assert book.recalculate() == ["Sheet1!C1"]
    assert book.get("Sheet1!C1") == 7


def test_a_lazy_branch_can_create_a_static_self_cycle():
    book = Workbook()
    book.set("Sheet1!A1", "=IF(TRUE,7,A1)")
    book.set("Sheet1!B1", "=IFERROR(A1,99)")
    assert book.get("Sheet1!A1") == Error.CYCLE
    assert book.get("Sheet1!B1") == 99
