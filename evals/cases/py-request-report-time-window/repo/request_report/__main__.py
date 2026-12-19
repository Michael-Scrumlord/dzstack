"""Command-line entry point for Request Report."""

import argparse
import sys
from contextlib import nullcontext
from pathlib import Path

from .records import InputError, read_requests
from .report import select_requests, summarize, write_json, write_table


def status_code(value: str) -> int:
    try:
        code = int(value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError("expected an integer status code") from exc
    if not 100 <= code <= 599:
        raise argparse.ArgumentTypeError("expected a status code from 100 through 599")
    return code


def make_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="request-report", description="Summarize JSON Lines request logs."
    )
    parser.add_argument("input", nargs="?", default="-", help="input file or - for stdin")
    parser.add_argument("--service", help="select an exact service name")
    parser.add_argument("--min-status", type=status_code, help="select status codes at or above this value")
    parser.add_argument("--format", choices=("table", "json"), default="table")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = make_parser().parse_args(argv)
    try:
        source = (
            nullcontext(sys.stdin)
            if args.input == "-"
            else Path(args.input).open(encoding="utf-8")
        )
        with source as stream:
            requests = read_requests(stream)
            selected = select_requests(requests, args.service, args.min_status)
            services = summarize(selected)
    except (OSError, UnicodeError, InputError) as exc:
        print(f"request-report: {exc}", file=sys.stderr)
        return 1

    writer = write_json if args.format == "json" else write_table
    writer(services, sys.stdout)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
