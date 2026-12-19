import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildInvoice } from '../src/invoice.ts';
import type { Activity, InvoiceRequest } from '../src/invoice.ts';

const storage: Activity = {
  id: 'storage-01',
  accountId: 'studio',
  occurredAt: '2024-06-12T10:00:00Z',
  status: 'posted',
  kind: 'charge',
  meter: 'storage',
  quantity: 4,
};

function invoice(entries: Activity[], options: Partial<InvoiceRequest> = {}) {
  return buildInvoice({
    accountId: 'studio',
    period: '2024-06',
    taxStatus: 'domestic',
    entries,
    ...options,
  });
}

test('bills both meters and adds tax to domestic storage', () => {
  const delivery: Activity = {
    ...storage, id: 'delivery-01', meter: 'delivery', quantity: 2,
  };
  const result = invoice([storage, delivery]);
  assert.deepEqual(result.lines.map(line => line.amountCents), [500, 150]);
  assert.equal(result.subtotalCents, 650);
  assert.equal(result.taxCents, 50);
  assert.equal(result.amountDueCents, 700);
});

test('ignores activity from another account, month, or void status', () => {
  const result = invoice([
    { ...storage, id: 'other', accountId: 'annex' },
    { ...storage, id: 'prior', occurredAt: '2024-05-31T23:59:59Z' },
    { ...storage, id: 'void', status: 'void' },
    storage,
  ]);
  assert.deepEqual(result.lines.map(line => line.id), ['storage-01']);
});

test('applies opening credit to an exempt invoice', () => {
  const result = invoice([storage], {
    taxStatus: 'exempt', openingCreditCents: 200,
  });
  assert.equal(result.totalCents, 500);
  assert.equal(result.creditAppliedCents, 200);
  assert.equal(result.amountDueCents, 300);
  assert.equal(result.closingCreditCents, 0);
});
