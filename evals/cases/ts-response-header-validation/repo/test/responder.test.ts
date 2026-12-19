import assert from 'node:assert/strict';
import test from 'node:test';
import { createResponder } from '../src/index.ts';

test('builds a JSON response with defaults and a custom status', () => {
  const reply = createResponder({ headers: { 'Cache-Control': 'no-store' } });
  const response = reply.json({ queued: true }, { status: 202 });

  assert.equal(response.status, 202);
  assert.equal(response.body, '{"queued":true}');
  assert.equal(response.headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(response.headers['cache-control'], 'no-store');
});

test('keeps a text body unchanged and supplies a text content type', () => {
  const response = createResponder().text('ready\n');

  assert.equal(response.status, 200);
  assert.equal(response.body, 'ready\n');
  assert.equal(response.headers['content-type'], 'text/plain; charset=utf-8');
});

test('builds an empty response without a default content type', () => {
  const response = createResponder().empty();

  assert.equal(response.status, 204);
  assert.equal(response.body, '');
  assert.equal(response.headers['content-type'], undefined);
});

test('merges header layers using case-insensitive names', () => {
  const reply = createResponder({
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/csv' },
  });
  const response = reply.text('sku,stock\nA8,5', {
    headers: { 'CACHE-CONTROL': ' private ', 'X-Report': 'inventory' },
  });

  assert.equal(response.headers['cache-control'], 'private');
  assert.equal(response.headers['content-type'], 'text/csv');
  assert.equal(response.headers['x-report'], 'inventory');
});

test('trims inherited repeated headers and copies their arrays for each descriptor', () => {
  const cookies = [' view=compact ', 'sort=name'];
  const reply = createResponder({ headers: { 'Set-Cookie': cookies } });
  const first = reply.empty();
  const values = first.headers['set-cookie'];

  assert.ok(Array.isArray(values));
  assert.deepEqual(values, ['view=compact', 'sort=name']);
  values.push('layout=wide');
  assert.deepEqual(reply.empty().headers['set-cookie'], ['view=compact', 'sort=name']);
  assert.deepEqual(cookies, [' view=compact ', 'sort=name']);
});
