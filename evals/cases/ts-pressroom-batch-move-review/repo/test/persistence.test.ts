import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Board } from '../src/board.ts';
import { FileSnapshotStore } from '../src/store.ts';
import { job, MemoryStore } from './support.ts';

test('opens an empty file-backed board and reads it again after a write', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pressroom-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = join(root, 'board.json');
  const board = new Board(new FileSnapshotStore(path), ['press-a']);
  assert.deepEqual(await board.list(), []);

  await board.book(job('inserts'));
  const reopened = new Board(new FileSnapshotStore(path), ['press-a']);
  assert.deepEqual(await reopened.list(), await board.list());
  assert.equal(typeof JSON.parse(await readFile(path, 'utf8')).version, 'number');
});

test('loads a version 1 file with explicit cleanup and preserves history', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pressroom-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = join(root, 'board.json');
  await writeFile(path, JSON.stringify({
    version: 1,
    tickets: [
      { ...job('old', { cleanup: 30 }), revision: 4, canceled: true },
      { ...job('inserts', { cleanup: 0 }), revision: 2, canceled: false },
    ],
  }));

  const board = new Board(new FileSnapshotStore(path), ['press-a']);
  assert.equal((await board.get('old'))?.canceled, true);
  assert.equal((await board.get('inserts'))?.cleanup, 0);
  await board.book(job('next', { start: 510 }));

  const reopened = new Board(new FileSnapshotStore(path), ['press-a']);
  assert.equal((await reopened.get('old'))?.cleanup, 30);
  assert.equal((await reopened.get('old'))?.revision, 4);
  assert.deepEqual((await reopened.list()).map(ticket => ticket.id), ['inserts', 'next']);
});

test('unreadable snapshots are not treated as empty boards', async () => {
  const store = new MemoryStore('{"version":99,"tickets":[]}');
  const board = new Board(store, ['press-a']);
  await assert.rejects(board.list(), { code: 'snapshot' });
  await assert.rejects(board.book(job('inserts')), { code: 'snapshot' });
  assert.equal(store.writes, 0);

  store.document = '{"version":1,"tickets":[';
  await assert.rejects(board.get('inserts'), { code: 'snapshot' });
});

test('duplicate IDs in a saved document are rejected', async () => {
  const stored = { ...job('inserts', { cleanup: 0 }), revision: 1, canceled: false };
  const store = new MemoryStore(JSON.stringify({ version: 1, tickets: [stored, stored] }));
  const board = new Board(store, ['press-a']);
  await assert.rejects(board.list(), { code: 'snapshot' });
});
