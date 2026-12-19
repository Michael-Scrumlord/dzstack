import pytest

from stockroom.__main__ import main
from stockroom.store import Balance, Movement, Stockroom


def test_balances_include_unstocked_items(tmp_path):
    database = tmp_path / "parts.sqlite3"
    store = Stockroom(database)
    store.add_item("SHIM", "Brass shim")
    store.add_item("BOLT", "M8 bolt")
    store.adjust("BOLT", 12, "supplier delivery")
    store.adjust("BOLT", -2, "bench stock")

    assert Stockroom(database).balances() == [
        Balance("BOLT", "M8 bolt", 10),
        Balance("SHIM", "Brass shim", 0),
    ]


def test_history_preserves_signed_movements_in_entry_order(tmp_path):
    store = Stockroom(tmp_path / "parts.sqlite3")
    store.add_item("WASHER", "Split washer")
    store.adjust("WASHER", -4, "assembly bench")
    assert store.balances() == [Balance("WASHER", "Split washer", -4)]
    store.adjust("WASHER", 8, "late delivery entry")

    assert store.history("WASHER") == [
        Movement(-4, "assembly bench"),
        Movement(8, "late delivery entry"),
    ]


def test_rejected_writes_leave_the_existing_data_intact(tmp_path):
    store = Stockroom(tmp_path / "parts.sqlite3")
    store.add_item("CAP", "Threaded cap")

    with pytest.raises(ValueError):
        store.add_item("CAP", "Different part")
    with pytest.raises(ValueError):
        store.adjust("UNKNOWN", 1, "stock count")
    with pytest.raises(ValueError):
        store.adjust("CAP", 0, "stock count")

    assert store.balances() == [Balance("CAP", "Threaded cap", 0)]
    assert store.history("CAP") == []


def test_cli_uses_the_selected_database_and_prints_tsv(tmp_path, capsys):
    args = ["--db", str(tmp_path / "bench.sqlite3")]
    assert main(args + ["add", "CLIP", "Retaining clip"]) == 0
    assert main(args + ["adjust", "CLIP", "6", "delivery"]) == 0
    assert capsys.readouterr().out == ""

    assert main(args + ["list"]) == 0
    assert capsys.readouterr().out == "SKU\tLABEL\tON_HAND\nCLIP\tRetaining clip\t6\n"

    assert main(args + ["history", "CLIP"]) == 0
    assert capsys.readouterr().out == "DELTA\tNOTE\n6\tdelivery\n"
