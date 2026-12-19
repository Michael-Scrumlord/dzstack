import assert from 'node:assert/strict';
import test from 'node:test';
import { renderCsv, renderMarkdown } from '../src/index.ts';
import type { Column } from '../src/index.ts';

const inventory = [
  { sku: 'R-04', available: 12, reserved: 2, note: 'Bin | top\nReserve' },
  { sku: 'A-11', available: 2, reserved: 2, note: null },
];

const columns: readonly Column<(typeof inventory)[number]>[] = [
  { key: 'sku', label: 'SKU' },
  {
    key: 'free',
    label: 'Free stock',
    align: 'right',
    value: (row) => row.available - row.reserved,
    format: (value) => `${value} units`,
  },
  { key: 'note' },
];

test('renders a CSV header and rows in input order', () => {
  assert.equal(renderCsv(inventory, { columns, emptyCell: '(none)' }), [
    'SKU,Free stock,note',
    'R-04,10 units,"Bin | top\nReserve"',
    'A-11,0 units,(none)',
  ].join('\n'));
});

test('supports tab-separated output with CRLF and no header', () => {
  const rows = [{ name: 'Hardware\t"small"' }, { name: 'Tools, mixed' }];
  assert.equal(renderCsv(rows, {
    columns: [{ key: 'name' }], delimiter: '\t', includeHeader: false, lineEnding: '\r\n',
  }), '"Hardware\t""small"""\r\nTools, mixed');
});

test('renders Markdown alignment, computed cells, and escaped notes', () => {
  assert.equal(renderMarkdown(inventory, { columns, emptyCell: '(none)' }), [
    '| SKU | Free stock | note |',
    '| --- | ---: | --- |',
    '| R-04 | 10 units | Bin \\| top<br>Reserve |',
    '| A-11 | 0 units | (none) |',
  ].join('\n'));
});

test('can pad the Markdown source to the widest cell in each column', () => {
  const rows = [{ aisle: '11', name: 'Power tools' }];
  assert.equal(renderMarkdown(rows, {
    columns: [{ key: 'aisle', align: 'center' }, { key: 'name' }], padColumns: true,
  }), [
    '| aisle | name        |',
    '| :---: | ---         |',
    '| 11    | Power tools |',
  ].join('\n'));
});

test('empty exports retain their normal headers', () => {
  const options = { columns: [{ key: 'sku', label: 'SKU' }] };
  assert.equal(renderCsv([], options), 'SKU');
  assert.equal(renderCsv([], { ...options, includeHeader: false }), '');
  assert.equal(renderMarkdown([], options), '| SKU |\n| --- |');
});

test('duplicate column keys are rejected', () => {
  const options = { columns: [{ key: 'sku' }, { key: 'sku' }] };
  assert.throws(() => renderCsv([], options));
  assert.throws(() => renderMarkdown([], options));
});
