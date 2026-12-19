"""Read a workbook snapshot and print selected computed cells."""

import argparse
import json
from pathlib import Path

from . import Workbook


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path, help="JSON snapshot")
    parser.add_argument("cells", nargs="+", help="qualified cell addresses")
    args = parser.parse_args()
    try:
        with args.workbook.open(encoding="utf-8") as stream:
            book = Workbook.from_dict(json.load(stream))
        book.recalculate()
        result = {address: book.get(address) for address in args.cells}
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
