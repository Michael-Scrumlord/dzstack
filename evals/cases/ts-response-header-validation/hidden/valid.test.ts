import assert from 'node:assert/strict';
import test from 'node:test';
import { createResponder } from '../src/index.ts';

test('preserves legal name punctuation, Latin-1, tabs, and empty strings', () => {
  const name = "X-Relay9!#$%&'*+-.^_`|~";
  const reply = createResponder({ headers: { 'X-Release': ' café  ' } });
  const response = reply.text('ready', {
    status: 202,
    headers: { [name]: '  a\tb: "c"  ', 'X-Empty': '' },
  });

  assert.equal(response.status, 202);
  assert.equal(response.body, 'ready');
  assert.equal(response.headers[name.toLowerCase()], 'a\tb: "c"');
  assert.equal(response.headers['x-release'], 'café');
  assert.equal(response.headers['x-empty'], '');
});

test('still applies defaults and overrides, preserving each repeated value in order', () => {
  const reply = createResponder({
    headers: { 'Content-Type': 'application/relay+json', 'Set-Cookie': [' theme=light '] },
  });
  const response = reply.json({ ok: true }, {
    headers: {
      'CONTENT-TYPE': 'application/problem+json',
      'Set-Cookie': [' density=compact; Path=/ ', 'theme=dark; Path=/'],
      'X-Region': 'west',
      'x-region': 'east',
    },
  });

  assert.equal(response.status, 200);
  assert.equal(response.body, '{"ok":true}');
  assert.equal(response.headers['content-type'], 'application/problem+json');
  assert.deepEqual(response.headers['set-cookie'], ['density=compact; Path=/', 'theme=dark; Path=/']);
  assert.equal(response.headers['x-region'], 'east');

  const next = reply.empty();
  assert.equal(next.status, 204);
  assert.equal(next.body, '');
  assert.equal(next.headers['content-type'], 'application/relay+json');
  assert.deepEqual(next.headers['set-cookie'], ['theme=light']);
});
