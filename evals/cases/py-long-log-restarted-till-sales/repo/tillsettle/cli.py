"""python3 -m tillsettle --date YYYY-MM-DD"""
import argparse
from datetime import date

from tillsettle.feed import load_day
from tillsettle.settle import settle_day


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="tillsettle", description="Settle one day's till sales.")
    parser.add_argument("--date", required=True, type=date.fromisoformat)
    args = parser.parse_args(argv)
    uploads, z_reports = load_day(args.date)
    print(f"settlement for {args.date}: {len(uploads)} uploads from {len(z_reports)} tills")
    return 0 if settle_day(uploads, z_reports).ok else 1
