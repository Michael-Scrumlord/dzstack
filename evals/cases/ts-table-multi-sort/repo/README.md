# Stocktable

Stocktable renders arrays of records as CSV or Markdown for inventory reports.
It has no dependencies. Run `node --test` from the project root with Node 24.

```ts
import { renderCsv, renderMarkdown } from './src/index.ts';

const rows = [
  { sku: 'WD-12', available: 8, reserved: 1 },
  { sku: 'BX-05', available: 2, reserved: 0 },
];
const columns = [
  { key: 'sku', label: 'SKU' },
  {
    key: 'remaining',
    label: 'Free stock',
    value: (row: (typeof rows)[number]) => row.available - row.reserved,
    format: (value: number | string | boolean) => `${value} units`,
    align: 'right' as const,
  },
];

console.log(renderMarkdown(rows, { columns }));
console.log(renderCsv(rows, { columns, includeHeader: false }));
```

## Rendering

Each export takes rows and an options object with a `columns` array. Columns
appear in the given order and must have distinct keys. A header uses the
column's `label`, or its `key` if the label is omitted.

- A column reads its raw value from `row[key]` unless it defines a `value(row)`
  accessor. Cell values can be strings, numbers, booleans, `null` or `undefined`.
- `null` and `undefined` render as `emptyCell`, which defaults to an empty
  string. Other values go through the column's optional `format(value, row)`
  function and otherwise use `String(value)`.
- CSV supports `delimiter` (comma by default, tab also supported),
  `includeHeader` (true by default), and `lineEnding` (LF by default, CRLF also
  supported). Fields containing the delimiter, a quote, or a line break are
  quoted, with any internal quotes doubled.
- Markdown always emits the header and separator. A column can specify `align`
  as `left`, `center` or `right`. Without alignment the separator is `---`.
  Cells escape backslashes and pipes and show line breaks as `<br>`. Set
  `padColumns: true` to align pipes in the Markdown source with spaces.
- Both exports omit a final line ending. With no rows,
  they emit only the normal header lines, or an empty string for headerless
  CSV. Rendering leaves the input rows and options unchanged.

## Sorting for exports

The requested `sortBy` option is a list of `{ key, direction? }` entries for
either renderer. `key` is the configured column key, including for columns
defined by an accessor. `direction` is `asc` by default or `desc`. An unknown
key throws an error, even when the input has no rows.

- Compare raw values before formatting. In a given sort column, present
  values will all be finite numbers or all be strings. Compare numbers
  numerically and strings with JavaScript's case-sensitive `<` and `>`
  (UTF-16 code unit order).
- For each sort column, `null` and `undefined` compare equal to each other and
  come after present values in both directions. Zero and the empty string are
  present values.
- Use the sort entries in list order. When two rows compare equal on one
  entry, including when both values are missing, move to the next entry. When
  all entries tie, keep the rows in their original relative order.
- An omitted or empty `sortBy` leaves rows in input order. Sorting preserves
  the regular formatting, headers and empty-table output. Treat the input
  rows, columns and sort entries as read-only.
