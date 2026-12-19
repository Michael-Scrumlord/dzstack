import assert from 'node:assert/strict';
import test from 'node:test';
import { WaypointDirectory } from '../src/index.ts';

test('folding scales with distinct raw spellings on both cold and warm batches', async () => {
  let folds = 0;
  const loads: string[][] = [];
  const directory = new WaypointDirectory({
    defaultArea: 'Main',
    areaAliases: { main: 'north', n: 'north' },
    capacity: 16,
    foundTtlMs: 100,
    missingTtlMs: 100,
    now: () => 0,
    fold: (component) => {
      folds += 1;
      return component.normalize('NFKC').toLowerCase();
    },
    load: async (keys) => {
      loads.push([...keys]);
      return keys.filter((key) => !key.endsWith(':absent'))
        .map((key) => ({ key, waypoint: { label: key, region: 'Plain' } }));
    },
  });
  const spellings = [' N:ＤＥＰＯＴ ', 'Depot', 'north:depot', 'N:absent', ' MAIN:ABSENT '];
  const expectedKeys = ['north:depot', 'north:depot', 'north:depot', 'north:absent', 'north:absent'];
  const bound = spellings.reduce((total, raw) => total + (raw.includes(':') ? 2 : 1), 0);

  for (const length of [6000, 12000]) {
    const indexes = Array.from({ length }, (_, i) => (i * 3) % spellings.length);
    const request = indexes.map((i) => spellings[i]);
    folds = 0;
    const results = await directory.lookupMany(request);
    assert.equal(results.length, request.length);
    for (const [position, id] of indexes.entries()) {
      assert.equal(results[position].requested, spellings[id]);
      assert.equal(results[position].key, expectedKeys[id]);
      assert.equal(results[position].waypoint?.label, id < 3 ? expectedKeys[id] : undefined);
    }
    assert.ok(folds <= bound, `folded ${folds} components for ${spellings.length} spellings (limit ${bound})`);
  }
  assert.deepEqual(loads, [['north:depot', 'north:absent']]);
});
