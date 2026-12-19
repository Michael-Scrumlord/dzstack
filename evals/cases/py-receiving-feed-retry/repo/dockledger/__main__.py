import argparse
import sys
from pathlib import Path

from .checkpoint import Checkpoint
from .exporter import export_receipts
from .feed import UnknownDock, load_dock_names
from .journal import Journal


def positive_integer(value: str) -> int:
    number = int(value)
    if number < 1:
        raise argparse.ArgumentTypeError("expected a positive integer")
    return number


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="dockledger")
    commands = parser.add_subparsers(dest="command", required=True)

    record = commands.add_parser("record", help="record a carton receipt")
    record.add_argument("--journal", required=True, type=Path)
    record.add_argument("receipt_id")
    record.add_argument("dock_code")
    record.add_argument("cartons", type=positive_integer)

    export = commands.add_parser("export", help="append receipts to a CSV feed")
    export.add_argument("--journal", required=True, type=Path)
    export.add_argument("--dock-names", required=True, type=Path)
    export.add_argument("--csv", required=True, type=Path)
    export.add_argument("--checkpoint", required=True, type=Path)
    export.add_argument("--page-size", type=positive_integer, default=100)
    return parser


def main(argv: list[str] | None = None) -> int:
    options = build_parser().parse_args(argv)
    journal = Journal(options.journal)
    if options.command == "record":
        journal.record(options.receipt_id, options.dock_code, options.cartons)
        return 0

    try:
        count = export_receipts(
            journal,
            Checkpoint(options.checkpoint),
            options.csv,
            load_dock_names(options.dock_names),
            options.page_size,
        )
    except (OSError, UnknownDock, ValueError) as error:
        print(f"Export stopped: {error}", file=sys.stderr)
        return 1

    print(f"Exported {count} receipt(s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
