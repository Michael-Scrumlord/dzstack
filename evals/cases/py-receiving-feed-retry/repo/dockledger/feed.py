import csv
import json
from pathlib import Path

from .journal import Receipt


class UnknownDock(Exception):
    pass


def load_dock_names(path: Path) -> dict[str, str]:
    names = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(names, dict) or any(
        not isinstance(name, str) or not name.strip() for name in names.values()
    ):
        raise ValueError("dock names must be a JSON object with non-empty names")
    return names


def receipt_row(receipt: Receipt, dock_names: dict[str, str]) -> tuple[str, str, int]:
    try:
        dock_name = dock_names[receipt.dock_code]
    except KeyError:
        raise UnknownDock(
            f"receipt {receipt.receipt_id} uses unknown dock {receipt.dock_code!r}"
        ) from None
    return receipt.receipt_id, dock_name, receipt.cartons


def append_page(
    path: Path, receipts: list[Receipt], dock_names: dict[str, str]
) -> None:
    with path.open("a", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream)
        if stream.tell() == 0:
            writer.writerow(("receipt_id", "dock", "cartons"))
        for receipt in receipts:
            writer.writerow(receipt_row(receipt, dock_names))
