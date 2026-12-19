# Lineweave

Lineweave merges three UTF-8 versions of a line-oriented document against a
common ancestor. The docs team uses it to sync runbooks across independently
edited copies. It has no runtime dependencies and supports Python 3.11 and
later.

```bash
python3 -m lineweave ancestor.txt desk.txt field.txt --style diff3 -o merged.txt
python3 -m pytest
```

Without `-o` / `--output`, the CLI writes the result to standard output. The
three paths are positional and ordered as base, local, incoming. Exit status
is 0 for a clean merge, 1 when the result contains conflicts, and 2 for invalid
arguments, decoding errors, or file errors. A result containing conflict
markers is still written. The CLI reads and writes UTF-8 without translating
line endings. Use `--ignore-trailing-space` to compare while ignoring layout
differences described below. Use `--style diff3` to include the ancestor in a
conflict. `--local-label`, `--base-label`, and `--incoming-label` change the
marker labels.

## Python API

```python
from lineweave import MarkerLabels, merge

result = merge(
    base_text,
    local_text,
    incoming_text,
    ignore_trailing_space=True,
    style="diff3",
    labels=MarkerLabels(local="DESK", base="SHARED", incoming="FIELD"),
)
print(result.conflicts)
```

The three documents are strings. `result.text` contains the merged document
and `result.conflicts` is the number of marked conflict regions. The defaults
are exact comparison and `style="merge"`, with labels LOCAL, BASE, INCOMING.

## Base coordinates and edit boundaries

Lineweave aligns each branch independently against the base with Python's
`difflib.SequenceMatcher` (with `autojunk=False`), using comparison keys for
whole lines. Each non-equal opcode forms one substantive edit. A replacement
or deletion consumes its half-open range of base lines. An insertion sits
at a gap between base lines, including the gaps at the beginning and end.

- Edits that consume base lines overlap only when they share a base line.
  Adjacent replacements or deletions can both apply.
- An insertion overlaps a consuming edit only strictly inside its base range.
  At the start boundary the insertion comes before that edit, and at the end
  boundary it comes after that edit. At a gap between two consuming edits,
  it comes between their contributions.
- Insertions from both branches at the same gap overlap. Identical changes
  at that gap appear once. Insertions at different gaps remain independent.
- Overlap is transitive. For instance, if an incoming replacement overlaps
  two local edits, they all belong to one region, including the base lines
  between the local edits. Adjacent independent regions stay separate,
  even when both produce conflicts. A region is rendered with each branch's
  edits applied to the full base slice for that region, retaining any lines
  that branch left alone. A pure insertion has an empty base slice.

One-sided regions apply directly. For a two-sided region, compare the two
branch projections with the selected comparison mode and the layout rules
below. If they compare equal, emit the local projection verbatim. If two
substantive projections differ, emit one conflict with the local and incoming
projections.

## Trailing spaces

Exact mode compares the whole line, including its ending. In relaxed mode
(`ignore_trailing_space=True` or `--ignore-trailing-space`), strip only the
ASCII space and tab suffix of the content part of each line for comparison.
Line endings, leading whitespace, and other whitespace characters still
participate in comparisons. Comparison never rewrites the output.

A line aligned as equal can still carry a change to its trailing spaces or
tabs. Each such change applies to its own base line, including an
unterminated last line. Preserve that line's layout change if the other
branch left the line alone. When both branches change just the layout of the
same line, keep the local version of that line. A substantive replacement
or deletion from the opposite branch supersedes layout changes only on the
base lines it consumes in a clean merge. An insertion consumes no base
lines. Layout changes never turn a clean region into a conflict or extend
a conflict to neighboring lines. When both sides make substantive edits in
the same region, compare their projections using the relaxed keys. Equal
projections use the local text, including its original spacing. In a real
conflict, each arm shows its branch's original spacing throughout the
region, even on lines where the opposite branch made a substantive change.

## Line endings and markers

LF and CRLF end a line. A final line can be unterminated. Bare CR and Unicode
line separators are ordinary content. Unchanged lines and lines taken from a
branch retain their exact text and endings, including mixed endings and a
missing final newline in a clean result.

The standard marker lines are `<<<<<<< LOCAL`, `=======`, and
`>>>>>>> INCOMING`, with the local arm first. In diff3 style, insert
`||||||| BASE` and the original base slice between the local arm and the
separator. Every marker line uses the first line ending found in base, or
failing that in local, then incoming, then LF. If a marker follows a
nonempty unterminated line, add that same ending to put the marker on its
own line. Empty arms add no blank line. Existing endings in the arm are
preserved.
