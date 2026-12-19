import assert from 'node:assert/strict';
import test from 'node:test';
import { WaypointDirectory } from '../src/index.ts';
import type { CacheWork } from '../src/index.ts';

function harness(capacity: number, ttlFor: (key: string) => number) {
  let time = 0;
  const visits: Record<CacheWork, number> = { expiry: 0, eviction: 0 };
  const directory = new WaypointDirectory({
    defaultArea: 'grid',
    capacity,
    foundTtlMs: 10_000,
    missingTtlMs: 10_000,
    now: () => time,
    onCacheWork: (kind) => { visits[kind] += 1; },
    load: async (keys) => keys.map((key) => ({
      key,
      ttlMs: ttlFor(key),
      waypoint: { label: key, region: 'Grid' },
    })),
  });
  return {
    directory, visits,
    setTime: (next: number) => { time = next; },
    reset: () => { visits.expiry = visits.eviction = 0; },
  };
}

test('expiry work stays bounded on warm hits, writes, and sparse expiry drains', async () => {
  const capacity = 1536;
  const { directory, visits, setTime, reset } = harness(capacity, (key) => {
    const match = /^grid:due-(\d+)$/u.exec(key);
    return match ? Number(match[1]) : 10_000;
  });
  const due = 48;
  const durable = Array.from({ length: capacity - due }, (_, i) => `hold-${i}`);
  const special = Array.from({ length: due }, (_, i) => `due-${i + 1}`);
  await directory.lookupMany([...durable, ...special]);
  const fillWork = visits.expiry;

  reset();
  for (const key of durable.slice(0, 64)) await directory.lookup(key);
  assert.ok(visits.expiry <= 64 * 96, `warm hits did ${visits.expiry} expiry visits`);

  reset();
  for (let time = 1; time <= due; time += 1) {
    setTime(time);
    if (time % 2 === 0) assert.equal(directory.state().resident, capacity - 1);
    await directory.lookup(`replacement-${time}`);
  }
  assert.ok(visits.expiry >= due, 'expiry drains must report the due residents they visited');
  assert.ok(visits.expiry <= due * 128,
    `draining and replacing ${due} expired residents did ${visits.expiry} expiry visits`);
  assert.ok(fillWork <= capacity * 96, `filling the cache did ${fillWork} expiry visits`);
});

test('capacity victim selection avoids a full walk even with varied promotions', async () => {
  const capacity = 1024;
  const rounds = 300;
  const { directory, visits, reset } = harness(capacity, () => 10_000);
  const original = Array.from({ length: capacity }, (_, i) => `post-${i}`);
  await directory.lookupMany(original);

  reset();
  for (let step = 0; step < rounds; step += 1) {
    await directory.lookup(original[capacity - 1 - step]);
    await directory.lookup(`new-${step}`);
  }
  assert.equal(directory.state().resident, capacity);
  assert.ok(visits.eviction >= rounds, 'each live victim must contribute a reported visit');
  assert.ok(visits.eviction <= rounds * 96,
    `selecting ${rounds} capacity victims did ${visits.eviction} eviction visits`);
  assert.ok(visits.expiry <= rounds * 128,
    `writing ${rounds} live replacements did ${visits.expiry} expiry visits`);
});

test('a sparse expiry drain does not process a history of invalidated keys', async () => {
  const capacity = 96;
  const { directory, visits, setTime, reset } = harness(capacity, (key) => {
    if (key === 'grid:early') return 1;
    return key.startsWith('grid:temporary-') ? 2 : 10_000;
  });
  const durable = Array.from({ length: capacity - 2 }, (_, i) => `hold-${i}`);
  await directory.lookupMany(['early', ...durable]);
  for (let step = 0; step < 3600; step += 1) {
    const key = `temporary-${step}`;
    await directory.lookup(key);
    directory.invalidate(key);
  }
  setTime(2);
  reset();
  assert.equal(directory.state().resident, durable.length);
  assert.ok(visits.expiry <= 768,
    `draining one live deadline did ${visits.expiry} visits after invalidation churn`);
});
