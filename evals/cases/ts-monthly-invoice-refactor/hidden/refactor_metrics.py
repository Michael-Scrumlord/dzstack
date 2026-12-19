"""Approximate size and repetition in the TypeScript source for craft scores."""

from collections import Counter
from pathlib import Path
import sys


def source_files(root):
    for path in sorted((Path(root) / "src").rglob("*.ts")):
        yield path.read_text(encoding="utf-8").splitlines()


def longest_indented_block(root):
    longest = 0
    for lines in source_files(root):
        length = 0
        for line in lines:
            if not line.strip():
                continue
            if line[0].isspace():
                length += 1
                longest = max(longest, length)
            else:
                length = 0
    return longest


def duplicated_windows(root):
    windows = Counter()
    for lines in source_files(root):
        code = [
            line.strip()
            for line in lines
            if any(char.isalnum() for char in line)
            and not line.lstrip().startswith("//")
        ]
        windows.update(tuple(code[index:index + 5]) for index in range(len(code) - 4))
    return sum(count - 1 for count in windows.values())


if __name__ == "__main__":
    metric_name, original, result = sys.argv[1:]
    metric, fraction = {
        "length": (longest_indented_block, 0.8),
        "duplication": (duplicated_windows, 0.75),
    }[metric_name]
    before, after = metric(original), metric(result)
    print(f"{metric_name}: {before} before, {after} after")
    sys.exit(0 if after <= before * fraction else 1)
