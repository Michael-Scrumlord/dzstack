"""Command-line interface for merging files without newline translation."""

import argparse
from collections.abc import Sequence
from pathlib import Path
import sys

from .merge import merge
from .model import ConflictStyle, MarkerLabels


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="lineweave",
        description="Merge two UTF-8 documents against their shared base.",
    )
    parser.add_argument("base", type=Path, help="common ancestor")
    parser.add_argument("local", type=Path, help="locally edited version")
    parser.add_argument("incoming", type=Path, help="incoming edited version")
    parser.add_argument(
        "-o", "--output",
        type=Path,
        help="write the merged document to this file (default: standard output)",
    )
    parser.add_argument(
        "--ignore-trailing-space",
        action="store_true",
        help="ignore trailing ASCII spaces and tabs when comparing lines",
    )
    parser.add_argument(
        "--style",
        choices=[style.value for style in ConflictStyle],
        default=ConflictStyle.MERGE.value,
        help="marker style (diff3 includes the base arm)",
    )
    defaults = MarkerLabels()
    parser.add_argument("--local-label", default=defaults.local)
    parser.add_argument("--base-label", default=defaults.base)
    parser.add_argument("--incoming-label", default=defaults.incoming)
    return parser


def _read(path: Path) -> str:
    return path.read_bytes().decode("utf-8")


def _write(path: Path | None, text: str) -> None:
    data = text.encode("utf-8")
    if path is None:
        sys.stdout.buffer.write(data)
    else:
        path.write_bytes(data)


def main(argv: Sequence[str] | None = None) -> int:
    parser = _parser()
    args = parser.parse_args(argv)

    try:
        labels = MarkerLabels(
            local=args.local_label,
            base=args.base_label,
            incoming=args.incoming_label,
        )
        result = merge(
            _read(args.base),
            _read(args.local),
            _read(args.incoming),
            ignore_trailing_space=args.ignore_trailing_space,
            style=args.style,
            labels=labels,
        )
        _write(args.output, result.text)
    except (OSError, ValueError) as exc:
        parser.exit(2, f"{parser.prog}: {exc}\n")

    return int(result.conflicts > 0)
