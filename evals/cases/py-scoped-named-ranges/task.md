We use LedgerGrid for a budget with a worksheet per department. Formulas like
`=SUM('Source Data'!B2:B12)*Settings!B1` work, but they're awkward to read. Can
you add named cells and ranges so I can write `=SUM(Expenses)*TaxRate`, give one
department its own Expenses range, and keep the shared one everywhere else?

Please add `book.define_name(name, target, *, sheet=None)` and
`book.remove_name(name, *, sheet=None)`. The target uses the same explicitly
sheet-qualified cell or range syntax we already have in formulas. With no
`sheet` the name is workbook-wide. With `sheet` it shadows the shared name
only in formulas on that worksheet. I want to be able to redefine or remove
names while the workbook is open, including names that a formula already uses
or is waiting for. The README has the rest of the naming rules and examples.

Please keep the normal formula behavior, particularly error handling and cycle
detection. We rely on the existing recalculation report, so a name change should
only invalidate formulas whose effective binding changed and their dependents.
We also save workbooks, so the names need to survive a save and load. Existing
snapshots should still open.

Run the tests from the repo root with `python3 -m pytest`.
