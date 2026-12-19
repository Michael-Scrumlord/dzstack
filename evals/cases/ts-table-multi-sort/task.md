Can you add sorting to the CSV and Markdown exports? I'm building a weekly
stock report and need to order it by warehouse, then by quantity descending
within each warehouse. I'd like to pass the same `sortBy: [{ key: 'warehouse' },
{ key: 'quantity', direction: 'desc' }]` option to `renderCsv` and
`renderMarkdown`. Use the rules in the README so both exports order rows the
same way, even when a quantity is missing or a formatter adds units. Reports
that leave out `sortBy` should still come out in input order.

You can run the tests with `node --test` from the project root.
