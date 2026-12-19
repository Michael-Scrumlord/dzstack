import assert from 'node:assert/strict';
import test from 'node:test';
import { WaypointDirectory } from '../src/index.ts';
import type { DirectoryOptions, DirectoryRow, Waypoint } from '../src/index.ts';

function row(key: string, ttlMs?: number, label = key): DirectoryRow {
  return { key, ttlMs, waypoint: { label, region: 'Survey district' } };
}

function make(options: Partial<DirectoryOptions> = {}) {
  return new WaypointDirectory({
    capacity: 4,
    defaultArea: ' METRO ',
    areaAliases: { Metro: 'east', e: 'east', w: 'west' },
    foundTtlMs: 20,
    missingTtlMs: 6,
    now: () => 0,
    load: async (keys) => keys.map((key) => row(key)),
    ...options,
  });
}

function controlledLoad() {
  const calls: {
    keys: readonly string[];
    resolve: (rows: readonly DirectoryRow[]) => void;
    reject: (error: Error) => void;
  }[] = [];
  const load: DirectoryOptions['load'] = (keys) => new Promise((resolve, reject) => {
    calls.push({ keys: [...keys], resolve, reject });
  });
  return { load, calls };
}

test('first canonical occurrence controls hit promotions and load write order', async () => {
  const calls: string[][] = [];
  const directory = make({
    capacity: 3,
    load: async (keys) => {
      calls.push([...keys]);
      return [...keys].reverse()
        .filter((key) => key !== 'east:missing')
        .map((key) => row(key));
    },
  });

  // Reverse backend order plus a missing row in the middle of the request.
  await directory.lookupMany(['first', 'missing', 'last', 'Ｅ:ＦＩＲＳＴ']);
  await directory.lookup('new');
  await directory.lookup('missing');
  await directory.lookup('last');
  await directory.lookup('first'); // evicted even though backend supplied it last
  const names = ['E:ＭＩＳＳＩＮＧ', ' last ', 'missing'];
  const results = await directory.lookupMany(names);
  assert.deepEqual(results.map((result) => result.requested), names);
  assert.deepEqual(results.map((result) => result.waypoint), [
    null, row('east:last').waypoint, null,
  ]);
  await directory.lookup('trail');
  await directory.lookup('ridge');
  await directory.lookup('last');
  await directory.lookup('missing'); // first canonical occurrence is older than last
  assert.deepEqual(calls, [
    ['east:first', 'east:missing', 'east:last'], ['east:new'], ['east:first'],
    ['east:trail'], ['east:ridge'], ['east:missing'],
  ]);
});

test('expired new entries free slots ahead of older live entries', async () => {
  let time = 0;
  const calls: string[][] = [];
  const directory = make({
    capacity: 3,
    now: () => time,
    load: async (keys) => {
      calls.push([...keys]);
      return keys.map((key) => row(key, key === 'east:flash' ? 3 : 40));
    },
  });

  await directory.lookupMany(['old', 'west:pass', 'flash']);
  time = 2;
  await directory.lookup('E:FLASH'); // newest and still expires at time 3
  time = 3;
  await directory.lookup('new');
  assert.deepEqual(directory.state(), { resident: 3, inFlight: 0 });
  await directory.lookupMany(['old', 'w:pass', 'new']);
  await directory.lookup('flash');
  assert.deepEqual(calls, [
    ['east:old', 'west:pass', 'east:flash'], ['east:new'], ['east:flash'],
  ]);
});

test('one snapshot for probes, and TTL begins when the full load is accepted', async () => {
  let time = 0;
  let tick = false;
  const backend = controlledLoad();
  const directory = make({
    now: () => tick ? time++ : time,
    load: backend.load,
    missingTtlMs: 4,
  });
  const original = directory.lookupMany(['a', 'b', 'missing']);
  time = 100;
  backend.calls[0].resolve([row('east:b', 4), row('east:a', 4)]);
  await original;

  time = 103;
  tick = true;
  const hits = await directory.lookupMany(['a', 'missing', 'b']);
  assert.deepEqual(hits.map((result) => result.waypoint?.label ?? null), [
    'east:a', null, 'east:b',
  ]);
  assert.equal(time, 104);
  tick = false;
  const expired = directory.lookupMany(['missing', 'a', 'b']);
  assert.deepEqual(backend.calls[1].keys, ['east:missing', 'east:a', 'east:b']);
  backend.calls[1].resolve([]);
  await expired;
});

test('zero capacity and zero TTL skip residency while preserving single-flight', async () => {
  for (const options of [{ capacity: 0 }, { foundTtlMs: 0, missingTtlMs: 0 }]) {
    const backend = controlledLoad();
    const directory = make({ ...options, load: backend.load });
    const first = directory.lookupMany(['a', 'b', 'a']);
    const second = directory.lookup('E:A');
    assert.equal(backend.calls.length, 1);
    assert.deepEqual(directory.state(), { resident: 0, inFlight: 2 });
    backend.calls[0].resolve([row('east:a')]);
    assert.equal((await first)[1].waypoint, null);
    assert.equal((await second).waypoint?.label, 'east:a');
    assert.deepEqual(directory.state(), { resident: 0, inFlight: 0 });
    const retry = directory.lookupMany(['b', 'a']);
    assert.deepEqual(backend.calls[1].keys, ['east:b', 'east:a']);
    backend.calls[1].resolve([row('east:a', 0)]);
    await retry;
  }
  const directory = make({ load: async (keys) => keys.map((key) => row(key, 0)) });
  await directory.lookupMany(['a', 'b']);
  assert.deepEqual(directory.state(), { resident: 0, inFlight: 0 });
});

test('invalid input never promotes earlier hits from that same batch', async () => {
  const calls: string[][] = [];
  const directory = make({
    capacity: 2,
    load: async (keys) => {
      calls.push([...keys]);
      return keys.map((key) => row(key));
    },
  });
  await directory.lookupMany(['a', 'b']);
  await assert.rejects(directory.lookupMany(['a', 'c', 'Ｅ：bad']));
  await directory.lookup('d');
  await directory.lookupMany(['b', 'd', 'a']);
  assert.deepEqual(calls, [['east:a', 'east:b'], ['east:d'], ['east:a']]);
});

test('invalidated and cleared loads cannot affect replacement ownership', async () => {
  const backend = controlledLoad();
  const directory = make({ load: backend.load });
  const original = directory.lookupMany(['a', 'b']);
  directory.invalidate('METRO:Ａ');
  const replacement = directory.lookup('e:a');
  backend.calls[0].resolve([row('east:a', 30, 'old'), row('east:b')]);
  assert.equal((await original)[0].waypoint?.label, 'old');
  assert.deepEqual(directory.state(), { resident: 1, inFlight: 1 });
  const joined = directory.lookup('a');
  assert.equal(backend.calls.length, 2);
  backend.calls[1].resolve([row('east:a', 30, 'replacement')]);
  assert.equal((await replacement).waypoint?.label, 'replacement');
  assert.equal((await joined).waypoint?.label, 'replacement');

  const detached = directory.lookup('c');
  directory.clear();
  const current = directory.lookupMany(['b', 'c']);
  const failure = assert.rejects(detached);
  backend.calls[2].reject(new Error('backend offline'));
  await failure;
  assert.deepEqual(directory.state(), { resident: 0, inFlight: 2 });
  backend.calls[3].resolve([row('east:c', 30, 'current')]);
  assert.deepEqual((await current).map((result) => result.waypoint?.label ?? null), [
    null, 'current',
  ]);
  assert.equal((await directory.lookup('c')).waypoint?.label, 'current');
  assert.equal(backend.calls.length, 4);
});

test('a late success after clear cannot overwrite a newer resident', async () => {
  const backend = controlledLoad();
  const directory = make({ load: backend.load });
  const detached = directory.lookup('a');
  directory.clear();
  const newer = directory.lookup('a');
  backend.calls[1].resolve([row('east:a', 20, 'new')]);
  await newer;
  backend.calls[0].resolve([row('east:a', 20, 'old')]);
  assert.equal((await detached).waypoint?.label, 'old');
  assert.equal((await directory.lookup('a')).waypoint?.label, 'new');
  assert.equal(backend.calls.length, 2);
});

test('malformed loads fail atomically, including joined callers', async () => {
  const badRows: DirectoryRow[][] = [
    [row('east:a'), row('east:a')],
    [row('east:a'), row('west:b')],
    [row('east:a'), row('east:b', -1)],
    [row('east:a'), { key: 'east:b', waypoint: { label: 'b' } as Waypoint }],
  ];

  for (const rows of badRows) {
    const backend = controlledLoad();
    const directory = make({ load: backend.load });
    const fill = directory.lookup('keep');
    backend.calls[0].resolve([row('east:keep')]);
    await fill;

    const bad = directory.lookupMany(['a', 'b']);
    const joined = directory.lookup('B');
    assert.equal(backend.calls.length, 2);
    const rejected = Promise.all([assert.rejects(bad), assert.rejects(joined)]);
    backend.calls[1].resolve(rows);
    await rejected;
    assert.deepEqual(directory.state(), { resident: 1, inFlight: 0 });
    const retry = directory.lookupMany(['a', 'b', 'keep']);
    assert.deepEqual(backend.calls[2].keys, ['east:a', 'east:b']);
    backend.calls[2].resolve([]);
    assert.equal((await retry)[2].waypoint?.label, 'east:keep');
  }
});

test('mixed deadlines and recency agree with a small independent model', async () => {
  const names = Array.from({ length: 19 }, (_, id) => [
    `post-${id}`, ` E:POST-${id} `, `METRO:post-${id}`, `w:post-${id}`,
  ]);

  for (const capacity of [0, 1, 5, 13]) {
    let time = 0;
    let seed = 153451 + capacity;
    function draw(bound: number): number {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed >>> 8) % bound;
    }

    const model = new Map<string, { value: Waypoint | null; until: number }>();
    const calls: string[][] = [];
    function supply(key: string): DirectoryRow | undefined {
      const id = Number(key.slice(key.lastIndexOf('-') + 1));
      if (id % 4 === 0) return undefined;
      const ttl = id % 5 === 0 ? undefined : (id * 3 + time) % 23;
      return row(key, ttl, `${key} observed at ${time}`);
    }
    const directory = make({
      capacity,
      now: () => time,
      load: async (keys) => {
        calls.push([...keys]);
        return [...keys].reverse().map(supply).filter((entry) => entry !== undefined);
      },
    });

    for (let step = 0; step < 230; step += 1) {
      time += draw(4);
      const references = Array.from({ length: draw(12) }, () => {
        const id = draw(names.length);
        const variant = draw(names[id].length);
        const key = `${variant === 3 ? 'west' : 'east'}:post-${id}`;
        return { key, requested: names[id][variant] };
      });
      for (const [key, entry] of model) {
        if (entry.until <= time) model.delete(key);
      }

      const action = draw(30);
      if (action === 0) {
        model.clear();
        directory.clear();
      } else if (action < 5 && references.length > 0) {
        model.delete(references[0].key);
        directory.invalidate(references[0].requested);
      } else {
        const values = new Map<string, Waypoint | null>();
        const misses = new Set<string>();
        for (const { key } of references) {
          const found = model.get(key);
          if (found !== undefined) {
            if (!values.has(key)) {
              model.delete(key);
              model.set(key, found);
              values.set(key, found.value);
            }
          } else {
            misses.add(key);
          }
        }
        for (const key of misses) {
          const found = supply(key);
          const value = found?.waypoint ?? null;
          const ttl = found ? found.ttlMs ?? 20 : 6;
          values.set(key, value);
          if (capacity > 0 && ttl > 0) {
            model.set(key, { value, until: time + ttl });
            if (model.size > capacity) model.delete(model.keys().next().value!);
          }
        }

        calls.length = 0;
        const actual = await directory.lookupMany(references.map(({ requested }) => requested));
        assert.deepEqual(calls, misses.size > 0 ? [[...misses]] : []);
        assert.deepEqual(actual, references.map((ref) => ({
          ...ref, waypoint: values.get(ref.key),
        })));
      }
      if (step % 8 === 0) {
        assert.deepEqual(directory.state(), { resident: model.size, inFlight: 0 });
      }
    }
  }
});
