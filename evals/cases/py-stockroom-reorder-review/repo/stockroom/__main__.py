import argparse
import sqlite3
from pathlib import Path

from .store import Stockroom


def make_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Track parts and stock movements")
    parser.add_argument("--db", type=Path, default=Path("parts.sqlite3"))
    commands = parser.add_subparsers(dest="command", required=True)

    add = commands.add_parser("add", help="register a new item")
    add.add_argument("sku")
    add.add_argument("label")

    adjust = commands.add_parser("adjust", help="log a stock movement")
    adjust.add_argument("sku")
    adjust.add_argument("delta", type=int)
    adjust.add_argument("note")

    commands.add_parser("list", help="show current stock for all items")

    history = commands.add_parser("history", help="show the movement log for an item")
    history.add_argument("sku")

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = make_parser()
    args = parser.parse_args(argv)

    try:
        store = Stockroom(args.db)
        if args.command == "add":
            store.add_item(args.sku, args.label)
        elif args.command == "adjust":
            store.adjust(args.sku, args.delta, args.note)
        elif args.command == "list":
            items = store.balances()
            print("SKU\tLABEL\tON_HAND")
            for item in items:
                print(f"{item.sku}\t{item.label}\t{item.on_hand}")
        elif args.command == "history":
            movements = store.history(args.sku)
            print("DELTA\tNOTE")
            for movement in movements:
                print(f"{movement.delta}\t{movement.note}")
    except (ValueError, sqlite3.Error) as error:
        parser.exit(1, f"stockroom: {error}\n")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
