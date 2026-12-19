import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildInvoice } from '../src/invoice.ts';
import type { Activity, InvoiceRequest } from '../src/invoice.ts';

function activity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: 'reading',
    accountId: 'workshop',
    occurredAt: '2024-02-01T00:00:00Z',
    status: 'posted',
    kind: 'charge',
    meter: 'storage',
    quantity: 1,
    ...overrides,
  };
}

function invoice(entries: readonly Activity[], overrides: Partial<InvoiceRequest> = {}) {
  return buildInvoice(Object.freeze({
    accountId: 'workshop',
    period: '2024-02',
    taxStatus: 'domestic',
    entries: Object.freeze(entries.map(entry => Object.freeze(entry))),
    ...overrides,
  }));
}

test('includes the UTC month boundaries, preserves input order and keeps repeated IDs', () => {
  const result = invoice([
    activity({ id: 'repeat', occurredAt: '2024-02-29T23:59:59Z', meter: 'delivery', activeDays: 1 }),
    activity({ id: 'other', accountId: 'office' }),
    activity({ id: 'waiver', kind: 'credit', activeDays: 0 }),
    activity({ id: 'void', status: 'void' }),
    activity({ id: 'repeat', quantity: 2, activeDays: 1 }),
    activity({ id: 'before', occurredAt: '2024-01-31T23:59:59Z' }),
    activity({ id: 'after', occurredAt: '2024-03-01T00:00:00Z' }),
  ]);
  assert.deepEqual(result, {
    accountId: 'workshop',
    period: '2024-02',
    lines: [
      { id: 'repeat', kind: 'charge', meter: 'delivery', description: 'Delivery', amountCents: 3, taxCents: 0 },
      { id: 'waiver', kind: 'credit', meter: 'storage', description: 'Storage credit', amountCents: 0, taxCents: 0 },
      { id: 'repeat', kind: 'charge', meter: 'storage', description: 'Storage', amountCents: 9, taxCents: 1 },
    ],
    subtotalCents: 12,
    taxCents: 1,
    totalCents: 13,
    openingCreditCents: 0,
    creditAppliedCents: 0,
    amountDueCents: 13,
    closingCreditCents: 0,
  });
});

test('rounds each amount and tax before applying a credit sign or summing', () => {
  const april = { occurredAt: '2024-04-10T12:00:00Z' };
  const result = invoice([
    activity({ ...april, id: 'delivery', meter: 'delivery', quantity: 3, activeDays: 1 }),
    activity({ ...april, id: 'delivery-reversal', meter: 'delivery', quantity: 3, activeDays: 1, kind: 'credit' }),
    activity({ ...april, id: 'storage-am', activeDays: 6 }),
    activity({ ...april, id: 'storage-pm', quantity: 2, activeDays: 3 }),
    activity({ ...april, id: 'storage-reversal', activeDays: 6, kind: 'credit' }),
  ], { period: '2024-04' });
  assert.deepEqual(result.lines.map(line => [line.amountCents, line.taxCents]), [
    [8, 0], [-8, 0], [25, 3], [25, 3], [-25, -3],
  ]);
  assert.equal(result.lines[1].description, 'Delivery credit');
  assert.equal(result.subtotalCents, 25);
  assert.equal(result.taxCents, 3);
  assert.equal(result.totalCents, 28);
});

test('prorates a non-leap February over 28 days', () => {
  const result = invoice([
    activity({ occurredAt: '2023-02-28T23:59:59Z', activeDays: 4 }),
  ], { period: '2023-02' });
  assert.deepEqual(result.lines.map(line => [line.amountCents, line.taxCents]), [[18, 2]]);
});

test('uses the rounded amount for tax and carries a net refund into the account balance', () => {
  const result = invoice([
    activity({ occurredAt: '2024-01-08T12:00:00Z', activeDays: 16, kind: 'credit' }),
    activity({ occurredAt: '2024-01-09T12:00:00Z', quantity: 0 }),
  ], { period: '2024-01', openingCreditCents: 200 });
  assert.deepEqual(result.lines.map(line => [line.amountCents, line.taxCents]), [[-65, -7], [0, 0]]);
  assert.equal(result.subtotalCents, -65);
  assert.equal(result.taxCents, -7);
  assert.equal(result.totalCents, -72);
  assert.equal(result.openingCreditCents, 200);
  assert.equal(result.creditAppliedCents, 0);
  assert.equal(result.amountDueCents, 0);
  assert.equal(result.closingCreditCents, 272);
});

test('exempts both kinds of storage rows and caps opening credit at the amount owed', () => {
  for (const openingCreditCents of [125, 600]) {
    const result = invoice([
      activity({ quantity: 2 }),
      activity({ kind: 'credit' }),
    ], { taxStatus: 'exempt', openingCreditCents });
    assert.deepEqual(result.lines.map(line => [line.amountCents, line.taxCents]), [[250, 0], [-125, 0]]);
    assert.equal(result.totalCents, 125);
    assert.equal(result.creditAppliedCents, 125);
    assert.equal(result.amountDueCents, 0);
    assert.equal(result.closingCreditCents, openingCreditCents - 125);
  }
});

test('leaves the opening credit intact for empty and offsetting invoices', () => {
  for (const entries of [[], [activity(), activity({ kind: 'credit' })]]) {
    const result = invoice(entries, { openingCreditCents: 75 });
    assert.equal(result.lines.length, entries.length);
    assert.equal(result.subtotalCents, 0);
    assert.equal(result.taxCents, 0);
    assert.equal(result.totalCents, 0);
    assert.equal(result.creditAppliedCents, 0);
    assert.equal(result.amountDueCents, 0);
    assert.equal(result.closingCreditCents, 75);
  }
});
