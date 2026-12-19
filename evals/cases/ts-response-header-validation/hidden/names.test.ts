import assert from 'node:assert/strict';
import test from 'node:test';
import { createResponder } from '../src/index.ts';

const invalidNames = [
  '',
  ' X-Region',
  'X-Region\t',
  'X Region',
  'X:Region',
  'X/Region',
  'X-Région',
  'X-Region\r',
  'X-Region\n',
];

for (const name of invalidNames) {
  test(`rejects a route header named ${JSON.stringify(name)}`, () => {
    assert.throws(() => createResponder().json({}, { headers: { [name]: 'west' } }));
  });
}

test('rejects a malformed default name even when the route supplies the canonical name', () => {
  assert.throws(() => {
    const reply = createResponder({ headers: { 'X-Region ': 'west' } });
    reply.text('ready', { headers: { 'x-region': 'east' } });
  });
});
