import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeWindows } from '../src/index.ts';

test('clips busy blocks and merges overlaps and touching boundaries', () => {
  const open = { start: '08:00', end: '12:00' };
  const busy = [
    { start: '10:00', end: '10:30' },
    { start: '07:30', end: '08:15' },
    { start: '10:30', end: '11:00' },
    { start: '09:45', end: '10:15' },
    { start: '11:45', end: '13:00' },
    { start: '06:00', end: '07:15' },
  ];

  assert.deepEqual(freeWindows(open, busy), [
    { start: '08:15', end: '09:45' },
    { start: '11:00', end: '11:45' },
  ]);
  assert.equal(busy[0].start, '10:00');
});

test('returns an empty list when the schedule is covered', () => {
  const open = { start: '14:00', end: '16:30' };
  assert.deepEqual(freeWindows(open, [
    { start: '13:00', end: '15:00' },
    { start: '15:00', end: '17:00' },
  ]), []);
});

test('accepts end-of-day midnight and rejects reversed windows', () => {
  const open = { start: '22:00', end: '24:00' };
  assert.deepEqual(freeWindows(open, []), [open]);
  assert.throws(() => freeWindows(open, [{ start: '23:00', end: '21:00' }]), RangeError);
});
