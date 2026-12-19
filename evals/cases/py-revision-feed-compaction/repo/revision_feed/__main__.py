"""Command-line entry point for compacting a catalog export."""

import argparse
import sys
from contextlib import nullcontext
from typing import TextIO

from . import compact
from .jsonl import FeedFormatError, read_records, write_records


def _parse_args(argv: list[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="python3 -m revision_feed",
        description="Keep the winning revision for each key in a catalog feed.",
    )
    parser.add_argument(
        "input",
        nargs="?",
        help="path to a UTF-8 JSON Lines file (defaults to stdin)",
    )
    parser.add_argument(
        "--live-only",
        action="store_true",
        help="omit deletion records from the compacted output",
    )
    return parser.parse_args(argv)


def _compact_stream(source: TextIO, destination: TextIO, *, live_only: bool) -> None:
    records = compact(read_records(source))
    write_records(records, destination, live_only=live_only)


def main(argv: list[str] | None = None) -> int:
    args = _parse_args(argv)
    try:
        source = (
            open(args.input, encoding="utf-8")
            if args.input is not None
            else nullcontext(sys.stdin)
        )
        with source as stream:
            _compact_stream(stream, sys.stdout, live_only=args.live_only)
    except (FeedFormatError, OSError, UnicodeError) as error:
        print(f"revision_feed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
