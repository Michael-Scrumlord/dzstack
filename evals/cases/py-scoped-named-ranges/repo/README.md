# LedgerGrid

LedgerGrid is a small Python workbook engine for computing figures from simple
budget and operations worksheets. It stores ordinary Python values and formula
text, recalculates edited workbooks on demand, and can move raw workbooks between
processes as JSON.

Run the suite from this directory with `python3 -m pytest`. LedgerGrid uses
Python 3.11 and has no runtime dependencies.

```python
from sheetcalc import Error, Workbook

book = Workbook(["Source Data", "Summary"])
book.set("'Source Data'!B2", 18)
book.set("'Source Data'!B3", 24)
book.set("Summary!C4", "=SUM('Source Data'!B3:B2)")
assert book.get("Summary!C4") == 42
```

## Worksheets and cells

The sheets passed to the constructor are fixed for the life of the workbook.
The default is `Sheet1`. Worksheets are matched case-insensitively but preserve
their spelling in output. A qualifier is an identifier or a single-quoted
worksheet name. Inside the quotes use two single quotes for a literal apostrophe,
as in `'April''s budget'!A1`. Qualifiers in `set` and `get` are required.
Column labels are case-insensitive letters, and row numbers start at 1 without
leading zeroes. An untouched or cleared cell reads as `None`.

`set(address, value)` takes a number, Boolean, text or `None`. Text starting
with `=` is formula text. Other text, including text that looks like an error
code, remains literal. `get(address)` refreshes dirty formulas before reading.

## Formulas

Within a formula, an unqualified coordinate belongs to the formula's own
worksheet. One qualifier applies to the whole rectangle in `Sheet1!A1:B2`.
Either order of endpoints describes the same rectangle, and rectangles iterate
in row-major order from the top-left. A cell reference gives a scalar. An
explicit range, even `A1:A1`, gives a rectangle. Returning a rectangle as a
cell's value or using one in scalar arithmetic yields `Error.VALUE`.

Expressions support numbers, strings in double quotes (doubled quotes escape
a quote), `TRUE`, `FALSE`, unary signs, arithmetic, comparisons and parentheses.
Arithmetic takes numbers and treats blanks as zero. Dividing by zero produces
`Error.DIV_ZERO`.

- `SUM(...)` and `COUNT(...)` flatten scalar and rectangular arguments in
  argument order. They ignore blanks, Booleans and text. Both propagate the
  first error they see.
- `INDEX(source, row, column)` uses one-based integer offsets. A scalar is
  treated as a 1 by 1 source. Offsets outside the source produce `Error.REF`.
  For a rectangle only the selected cell's value is returned, so errors in
  other cells of the rectangle do not affect the result.
- `IF(condition, when_true, when_false)` evaluates only the chosen result
  expression. `IFERROR(expression, fallback)` evaluates the fallback only
  if the first expression evaluates to an error. Both can pass a rectangle
  along to another function.
- Unrecognized function calls give `Error.NAME`. Invalid formula syntax
  produces `Error.PARSE`. References with a missing worksheet or invalid
  coordinate produce `Error.REF` when evaluated.

Errors are members of the public `Error` enum and propagate through arithmetic.
Dependencies are static. They include every cell of a rectangle and every
reference in a formula, even in unselected `IF` or `IFERROR` branches and
unselected `INDEX` positions. All formula cells in a dependency cycle give
`Error.CYCLE`, including self-references. A formula outside a cycle can
handle an error from a cycle cell with `IFERROR`.

`recalculate()` returns the canonical qualified addresses of the dirty formulas
it refreshed, once per cell, including formulas whose values are errors or
remain the same. Literal cells are never reported. Among acyclic formulas,
dirty dependencies are refreshed before their users. The ordering of independent
cells is unspecified. Another call with no edits returns `[]`. Multiple edits
can be made before recalculating. A changed cell invalidates its dependents even
if it was blank or the edit ultimately produces the same computed result.

## Requested named references

```python
book.define_name("Expenses", "'Source Data'!B2:B3")
book.define_name("TaxRate", "Summary!B1")
book.define_name("Expenses", "'Source Data'!B4:B8", sheet="Summary")
book.set("Summary!C4", "=SUM(Expenses)*TaxRate")
book.remove_name("expenses", sheet="summary")  # Summary now uses B2:B3
```

- Names are case-insensitive ASCII identifiers matching
  `[A-Za-z_][A-Za-z0-9_]*`. Reserve `TRUE`, `FALSE`, and any name made of
  letters followed by digits, even if the digits would make an invalid row.
  Function names are allowed. Bare `SUM` is a name and `SUM(...)` is still
  a built-in call. Names are used as bare identifiers, without a worksheet
  qualifier or a range suffix. `Summary!Expenses` and `Expenses:B3` are
  invalid formula syntax.
- A worksheet-local name takes precedence over a workbook-wide name. Scope is
  determined by the worksheet containing the formula that uses the name. A
  target can point into any worksheet, regardless of the name's scope. An
  evaluated name without a binding yields `Error.NAME`, and the ordinary lazy
  function rules apply to expressions containing it.
- A target is a single explicitly qualified cell or rectangle, with the same
  qualifier, coordinate, whitespace and endpoint rules used for direct
  references in formulas. It must address an existing worksheet. A definition
  can point to blank cells. Aliases to other names, expressions, and rectangles
  with separately qualified endpoints are invalid. A name behaves like the
  corresponding direct reference in formulas, including the difference
  between `Sheet1!A1` and `Sheet1!A1:A1`.
- Pass the worksheet's actual name, without formula quotes, as `sheet` to
  either method, or omit it for workbook scope. Defining an existing name in
  the same scope replaces that entry. Removing a valid missing name is a
  no-op. Invalid names, targets, or scope worksheets raise `ValueError`
  before changing any workbook state.
- A name edit invalidates formulas that mention the name anywhere in the
  formula and whose effective target changes, plus their transitive cell
  dependents. Missing to bound and bound to missing count as changes.
  Changing a shared name under a local override, changing a name that no
  formula uses, and replacing or falling back to an equivalent normalized
  target do not invalidate those formulas. Single cells and explicit
  rectangles are distinct targets. The current cell values do not affect
  target equivalence. The dependency graph must reflect the new target so
  future cell edits, newly introduced cycles, and broken cycles are handled
  by the usual recalculation rules.

## Snapshots

`to_dict()` returns JSON-compatible data. It includes `sheets`, the list of
worksheet names, and `cells`, a mapping of qualified cell addresses to raw
values. These are also the only keys required in existing snapshots.
`Workbook.from_dict(data)` restores a snapshot, including all workbook-wide
and local names for snapshots with name definitions. This applies even to
definitions that have not been used in any formula. The restored workbook
supports later cell and name edits just like the original. Caches and pending
recalculation state are transient and rebuilt from workbook contents.

```sh
python3 -m sheetcalc budget.json 'Summary!C4'
```
