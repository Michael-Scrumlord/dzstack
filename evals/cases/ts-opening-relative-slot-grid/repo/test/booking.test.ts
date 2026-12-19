import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findSlot } from '../src/index.ts';

test('skips a gap too short to fit the appointment and allows a start at a busy end', () => {
  const open = { start: '09:00', end: '11:00' };
  const busy = [{ start: '09:15', end: '09:45' }];

  assert.deepEqual(findSlot(open, busy, { durationMinutes: 30 }), {
    start: '09:45', end: '10:15',
  });
});

test('can finish exactly at closing', () => {
  const open = { start: '15:00', end: '16:00' };
  assert.deepEqual(findSlot(open, [], { durationMinutes: 30, notBefore: '15:20' }), {
    start: '15:30', end: '16:00',
  });
  assert.equal(findSlot(open, [], { durationMinutes: 30, notBefore: '15:31' }), null);
});

test('rejects invalid durations and steps', () => {
  const open = { start: '09:00', end: '11:00' };
  assert.throws(() => findSlot(open, [], { durationMinutes: 0 }), RangeError);
  assert.throws(() => findSlot(open, [], { durationMinutes: 30, stepMinutes: 2.5 }), RangeError);
});
