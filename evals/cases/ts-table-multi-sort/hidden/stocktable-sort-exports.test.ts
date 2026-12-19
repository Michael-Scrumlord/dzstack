import assert from 'node:assert/strict';
import test from 'node:test';
import { renderCsv, renderMarkdown } from './src/index.ts';
import type { Column } from './src/index.ts';

const renderers = {
  renderCsv: { render: renderCsv, formatOptions: { delimiter: '\t', includeHeader: false } },
  renderMarkdown: { render: renderMarkdown, formatOptions: { padColumns: true } },
} as const;

for (const [name, { render, formatOptions }] of Object.entries(renderers)) {
  test(`${name} sorts computed raw values and preserves rendering options and inputs`, () => {
    const low = Object.freeze({ sku: 'low', free: 99, available: 3, reserved: 1 });
    const high = Object.freeze({ sku: 'high', free: 0, available: 13, reserved: 1 });
    const rows = Object.freeze([low, high]);
    const columns: readonly Column<(typeof rows)[number]>[] = Object.freeze([
      Object.freeze({ key: 'sku' }),
      Object.freeze({
        key: 'free', label: 'Free stock', align: 'right' as const,
        value: (row: (typeof rows)[number]) => row.available - row.reserved,
        format: (value: string | number | boolean) => `${value} units`,
      }),
    ]);
    const options = { columns, ...formatOptions };
    const sortBy = Object.freeze([Object.freeze({ key: 'free' })]);

    assert.equal(render(rows, Object.freeze({ ...options, sortBy })), render([low, high], options));
    assert.equal(render([high, low], Object.freeze({ ...options, sortBy })), render(rows, options));
    assert.equal(render(rows, { ...options, sortBy: [{ key: 'free', direction: 'desc' }] }),
      render([high, low], options));
  });

  test(`${name} preserves input order with an empty sort list and normal output with no rows`, () => {
    const rows = [{ sku: 'Z-01' }, { sku: 'A-01' }];
    const options = { columns: [{ key: 'sku' }], ...formatOptions };

    assert.equal(render(rows, { ...options, sortBy: [] }), render(rows, options));
    assert.equal(render([], { ...options, sortBy: [{ key: 'sku' }] }), render([], options));
  });

  test(`${name} rejects unknown column keys even when a row has that property or rows are empty`, () => {
    const options = {
      columns: [{ key: 'sku' }],
      sortBy: [{ key: 'sku' }, { key: 'warehouse' }],
    };

    assert.throws(() => render([{ sku: 'A-01', warehouse: 'north' }], options));
    assert.throws(() => render([], options));
  });
}
