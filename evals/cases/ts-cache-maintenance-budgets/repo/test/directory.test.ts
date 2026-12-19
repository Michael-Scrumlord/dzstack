import assert from 'node:assert/strict';
import test from 'node:test';
import { WaypointDirectory } from '../src/index.ts';
import type { DirectoryOptions, DirectoryRow } from '../src/index.ts';

function row(key: string, ttlMs?: number): DirectoryRow {
  return { key, waypoint: { label: key, region: 'North' }, ttlMs };
}

function setup(overrides: Partial<DirectoryOptions> = {}) {
  let time = 0;
  const calls: string[][] = [];
  const directory = new WaypointDirectory({
    defaultArea: 'North',
    areaAliases: { n: 'north' },
    capacity: 3,
    foundTtlMs: 50,
    missingTtlMs: 10,
    now: () => time,
    load: async (keys) => {
      calls.push([...keys]);
      return keys.filter((key) => !key.endsWith(':absent')).map((key) => row(key));
    },
    ...overrides,
  });
  return { directory, calls, setTime: (next: number) => { time = next; } };
}

test('keeps positions while aliases share a canonical directory record', async () => {
  const { directory, calls } = setup();
  const names = [' N:ＤＥＰＯＴ ', 'north:park', 'depot', 'Absent', 'N:DEPOT'];
  const result = await directory.lookupMany(names);
  assert.deepEqual(result.map((item) => item.requested), names);
  assert.deepEqual(result.map((item) => item.key), [
    'north:depot', 'north:park', 'north:depot', 'north:absent', 'north:depot',
  ]);
  assert.equal(result[3].waypoint, null);
  assert.deepEqual(result[0].waypoint, { label: 'north:depot', region: 'North' });
  assert.deepEqual(calls, [['north:depot', 'north:park', 'north:absent']]);
});

test('uses separate TTLs for found and absent waypoints', async () => {
  const { directory, setTime, calls } = setup();
  await directory.lookupMany(['depot', 'absent']);
  setTime(9);
  await directory.lookupMany(['absent', 'depot']);
  assert.equal(calls.length, 1);
  setTime(10);
  await directory.lookupMany(['absent', 'depot']);
  assert.deepEqual(calls[1], ['north:absent']);
  assert.deepEqual(directory.state(), { resident: 2, inFlight: 0 });
});

test('evicts the least recently used waypoint when every resident is live', async () => {
  const { directory, calls } = setup();
  await directory.lookupMany(['lake', 'park', 'depot']);
  await directory.lookup('lake');
  await directory.lookup('trail');
  await directory.lookupMany(['depot', 'lake', 'park']);
  assert.deepEqual(calls, [
    ['north:lake', 'north:park', 'north:depot'], ['north:trail'], ['north:park'],
  ]);
});

test('joins a load and keeps unrelated keys in a separate loader call', async () => {
  const batches = new Map<string, (rows: DirectoryRow[]) => void>();
  const { directory } = setup({
    load: (keys) => new Promise((resolve) => { batches.set(keys.join(','), resolve); }),
  });
  const first = directory.lookup('depot');
  const second = directory.lookupMany(['N:DEPOT', 'park', 'depot']);
  assert.deepEqual([...batches.keys()], ['north:depot', 'north:park']);
  assert.equal(directory.state().inFlight, 2);
  batches.get('north:park')!([row('north:park')]);
  batches.get('north:depot')!([row('north:depot')]);
  assert.equal((await first).key, 'north:depot');
  assert.deepEqual((await second).map((result) => result.waypoint?.label), [
    'north:depot', 'north:park', 'north:depot',
  ]);
  assert.equal(directory.state().inFlight, 0);
});

test('rejects unexpected loader rows and allows a retry', async () => {
  let attempts = 0;
  const { directory } = setup({
    load: async (keys) => ++attempts === 1 ? [row('north:unexpected')] : keys.map((key) => row(key)),
  });
  await assert.rejects(directory.lookup('depot'));
  assert.deepEqual(directory.state(), { resident: 0, inFlight: 0 });
  assert.equal((await directory.lookup('depot')).waypoint?.label, 'north:depot');
});

test('empty and invalid batches do not ask the loader for anything', async () => {
  const { directory, calls } = setup();
  assert.deepEqual(await directory.lookupMany([]), []);
  await assert.rejects(directory.lookupMany(['depot', 'north:bad code']));
  await assert.rejects(directory.lookup('north：depot'));
  assert.deepEqual(calls, []);
});
