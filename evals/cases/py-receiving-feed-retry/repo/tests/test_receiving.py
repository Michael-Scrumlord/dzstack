import csv
import json

import pytest

from dockledger.__main__ import main


@pytest.fixture
def desk(tmp_path):
    journal = tmp_path / "receipts.db"
    dock_names = tmp_path / "docks.json"
    csv_path = tmp_path / "receiving.csv"
    checkpoint = tmp_path / "receiving.json"
    dock_names.write_text(
        json.dumps({"north": "North dock", "west": "West, door 2"}),
        encoding="utf-8",
    )
    return journal, dock_names, csv_path, checkpoint


def record(desk, receipt_id, dock_code, cartons):
    journal, _, _, _ = desk
    return main(
        ["record", "--journal", str(journal), receipt_id, dock_code, str(cartons)]
    )


def export(desk, page_size=2):
    journal, dock_names, csv_path, checkpoint = desk
    return main(
        [
            "export",
            "--journal", str(journal),
            "--dock-names", str(dock_names),
            "--csv", str(csv_path),
            "--checkpoint", str(checkpoint),
            "--page-size", str(page_size),
        ]
    )


def read_csv(desk):
    with desk[2].open(encoding="utf-8", newline="") as stream:
        return list(csv.reader(stream))


def test_export_orders_receipts_across_pages(desk):
    assert record(desk, "delivery-10", "north", 12) == 0
    assert record(desk, "delivery-2", "west", 8) == 0
    assert record(desk, "delivery-7", "north", 4) == 0

    assert export(desk) == 0
    assert read_csv(desk) == [
        ["receipt_id", "dock", "cartons"],
        ["delivery-10", "North dock", "12"],
        ["delivery-2", "West, door 2", "8"],
        ["delivery-7", "North dock", "4"],
    ]
    assert json.loads(desk[3].read_text(encoding="utf-8")) == {"last_sequence": 3}


def test_successive_exports_append_new_receipts(desk, capsys):
    assert record(desk, "delivery-1", "north", 3) == 0
    assert export(desk) == 0
    assert record(desk, "delivery-2", "west", 6) == 0
    assert export(desk) == 0
    assert export(desk) == 0

    assert read_csv(desk) == [
        ["receipt_id", "dock", "cartons"],
        ["delivery-1", "North dock", "3"],
        ["delivery-2", "West, door 2", "6"],
    ]
    assert capsys.readouterr().out.splitlines() == [
        "Exported 1 receipt(s)",
        "Exported 1 receipt(s)",
        "Exported 0 receipt(s)",
    ]


def test_recording_same_id_keeps_original_receipt(desk):
    assert record(desk, "delivery-1", "north", 3) == 0
    assert record(desk, "delivery-1", "west", 20) == 0
    assert export(desk) == 0
    assert read_csv(desk)[1:] == [["delivery-1", "North dock", "3"]]


def test_export_reports_missing_dock_name(desk, capsys):
    assert record(desk, "delivery-1", "east", 15) == 0
    assert export(desk) == 1
    assert "east" in capsys.readouterr().err
    assert not desk[3].exists()
