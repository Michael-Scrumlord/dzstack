import assert from 'node:assert/strict';
import test from 'node:test';
import { createResponder } from '../src/index.ts';

const invalidValues = [
  'west\r\ncoast',
  'west\ncoast',
  'west\rcoast',
  '\rwest',
  'west\n',
  'west\u0000coast',
  'west\u001fcoast',
  'west\u007fcoast',
  'west\u0100',
  'west\u2028',
];

for (const value of invalidValues) {
  test(`rejects ${JSON.stringify(value)} as a route header value`, () => {
    assert.throws(() => createResponder().text('ready', { headers: { 'X-Region': value } }));
  });
}

test('rejects an invalid member of a repeated route header', () => {
  assert.throws(() => createResponder().empty({
    headers: { 'Set-Cookie': ['theme=light', 'locale=en\n', 'density=compact'] },
  }));
});

test('rejects an invalid default string even when a route header overrides it', () => {
  assert.throws(() => {
    const reply = createResponder({ headers: { 'X-Region': 'west\u0000' } });
    reply.json({}, { headers: { 'x-region': 'east' } });
  });
});

test('rejects an invalid member of a repeated default header', () => {
  assert.throws(() => {
    const reply = createResponder({ headers: { 'Set-Cookie': ['theme=light', '\rlocale=en'] } });
    reply.empty();
  });
});

test('rejects an invalid value that a later entry in the same record would replace', () => {
  assert.throws(() => createResponder().json({}, {
    headers: { 'X-Region': 'west\n', 'x-region': 'east' },
  }));
});
