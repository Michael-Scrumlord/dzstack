import assert from 'node:assert/strict';
import test from 'node:test';
import { renderCsv, renderMarkdown } from './src/index.ts';

const renderers = { renderCsv, renderMarkdown };

for (const [name, render] of Object.entries(renderers)) {
  test(`${name} orders by column priority and keeps complete ties stable`, () => {
    const rows = [
      { sku: 'b-low', warehouse: 'b', quantity: 2 },
      { sku: 'a-first', warehouse: 'a', quantity: 2 },
      { sku: 'b-high', warehouse: 'b', quantity: 12 },
      { sku: 'a-high', warehouse: 'a', quantity: 12 },
      { sku: 'a-second', warehouse: 'a', quantity: 2 },
      { sku: 'first-uppercase', warehouse: 'A', quantity: 0 },
      { sku: 'empty-key', warehouse: '', quantity: 0 },
    ];
    const options = { columns: [{ key: 'sku' }, { key: 'warehouse' }, { key: 'quantity' }] };
    const sortBy = Object.freeze([
      Object.freeze({ key: 'warehouse' }),
      Object.freeze({ key: 'quantity', direction: 'desc' as const }),
    ]);
    const expected = [rows[6], rows[5], rows[3], rows[1], rows[4], rows[2], rows[0]];

    assert.equal(render(rows, { ...options, sortBy }), render(expected, options));
  });

  test(`${name} compares missing values equally and keeps them last in either direction`, () => {
    const missingLate = { sku: 'missing-late', rank: null, batch: 'b' };
    const zero = { sku: 'zero', rank: 0, batch: 'a' };
    const missingFirst = { sku: 'missing-first', batch: 'a' };
    const positive = { sku: 'positive', rank: 11, batch: 'a' };
    const negative = { sku: 'negative', rank: -2, batch: 'a' };
    const missingSecond = { sku: 'missing-second', rank: undefined, batch: 'a' };
    const rows = [missingLate, zero, missingFirst, positive, negative, missingSecond];
    const options = {
      columns: [{ key: 'sku' }, { key: 'rank' }, { key: 'batch' }],
      emptyCell: '?',
    };

    assert.equal(render(rows, {
      ...options, sortBy: [{ key: 'rank', direction: 'asc' }, { key: 'batch' }],
    }), render([negative, zero, positive, missingFirst, missingSecond, missingLate], options));

    assert.equal(render(rows, {
      ...options, sortBy: [{ key: 'rank', direction: 'desc' }, { key: 'batch' }],
    }), render([positive, zero, negative, missingFirst, missingSecond, missingLate], options));
  });

  test(`${name} sorts strings in descending code unit order`, () => {
    const rows = [{ band: 'A' }, { band: 'ä' }, { band: 'Z' }, { band: 'a' }];
    const options = { columns: [{ key: 'band' }] };
    const sortBy = [{ key: 'band', direction: 'desc' }] as const;

    assert.equal(render(rows, { ...options, sortBy }),
      render([rows[1], rows[3], rows[2], rows[0]], options));
  });

  test(`${name} can break a tie using the third sort key`, () => {
    const rows = [
      { warehouse: 'west', shelf: 1, sku: 'D-02' },
      { warehouse: 'east', shelf: 2, sku: 'B-01' },
      { warehouse: 'east', shelf: 1, sku: 'A-01' },
      { warehouse: 'east', shelf: 2, sku: 'C-05' },
      { warehouse: 'east', shelf: 1, sku: 'E-04' },
    ];
    const options = { columns: [{ key: 'sku' }, { key: 'warehouse' }, { key: 'shelf' }] };
    const sortBy = [{ key: 'warehouse' }, { key: 'shelf' }, { key: 'sku', direction: 'desc' }] as const;

    assert.equal(render(rows, { ...options, sortBy }),
      render([rows[4], rows[2], rows[3], rows[1], rows[0]], options));
  });
}
