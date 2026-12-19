// Author verification. Copy this file to test/ in a scratch copy with
// change.patch applied. A review submission leaves the starter code intact.
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';
import { Board } from '../src/board.ts';
import { job, MemoryStore } from './support.ts';

const presses = ['press-a', 'press-b'];

test('version 1 rows keep the old default cleanup after the first save', async () => {
  const store = new MemoryStore(JSON.stringify({
    version: 1,
    tickets: [
      { ...job('legacy', { start: 100 }), revision: 1, canceled: false },
      { ...job('zero', { start: 300, cleanup: 0 }), revision: 1, canceled: false },
    ],
  }));
  const board = new Board(store, presses);
  await board.book(job('unrelated', { press: 'press-b' }));
  const reopened = new Board(store, presses);
  assert.equal((await reopened.get('legacy'))?.cleanup, 15);
  assert.equal((await reopened.get('zero'))?.cleanup, 0);
  await assert.rejects(reopened.book(job('intrudes', { start: 135 })), { code: 'conflict' });
  await reopened.book(job('fits', { start: 145 }));
});

class PausableStore extends MemoryStore {
  nextSave?: { enter: () => void; proceed: Promise<void> };

  async save(document: string): Promise<void> {
    const pause = this.nextSave;
    if (pause) {
      this.nextSave = undefined;
      pause.enter();
      await pause.proceed;
    }
    await super.save(document);
  }
}

test('a queued batch checks the booking committed ahead of it', async () => {
  const store = new PausableStore();
  const board = new Board(store, presses);
  await board.book(job('moving', { start: 100, cleanup: 0 }));

  const entered = Promise.withResolvers<void>();
  const released = Promise.withResolvers<void>();
  store.nextSave = { enter: entered.resolve, proceed: released.promise };
  const ahead = board.book(job('first', { press: 'press-b', start: 500, cleanup: 0 }));
  await entered.promise;

  const later = board.moveBatch([
    { id: 'moving', revision: 1, press: 'press-b', start: 510 },
  ]);
  const rejected = assert.rejects(later, { code: 'conflict' });
  // Drain the in-memory read and planning microtasks while the prior save waits.
  await setImmediate();
  released.resolve();
  await ahead;
  await rejected;
  assert.equal((await board.get('moving'))?.press, 'press-a');
  assert.equal((await board.get('first'))?.start, 500);
});

test('incoming jobs cannot occupy each other’s cleanup time', async () => {
  const store = new MemoryStore();
  const board = new Board(store, presses);
  await board.book(job('ink', { start: 100, run: 20, cleanup: 15 }));
  await board.book(job('paper', { start: 300, run: 20, cleanup: 0 }));
  const before = await board.list();

  await assert.rejects(board.moveBatch([
    { id: 'ink', revision: 1, press: 'press-b', start: 500 },
    { id: 'paper', revision: 1, press: 'press-b', start: 525 },
  ]), { code: 'conflict' });
  assert.deepEqual(await board.list(), before);
});

test('a stale entry invalidates a batch even when it asks for the current placement', async () => {
  const store = new MemoryStore();
  const board = new Board(store, presses);
  await board.book(job('cover', { start: 100, label: 'Covers' }));
  await board.book(job('insert', { start: 300, label: 'Inserts' }));
  await board.move('cover', 1, { press: 'press-b', start: 110 });

  const before = await board.list();
  await assert.rejects(board.moveBatch([
    { id: 'cover', revision: 1, press: 'press-b', start: 110 },
    { id: 'insert', revision: 1, press: 'press-a', start: 330 },
  ]), { code: 'stale' });
  assert.deepEqual(await board.list(), before);
});

test('vacated slots can be exchanged and results follow request order', async () => {
  const board = new Board(new MemoryStore(), presses);
  await board.book(job('alpha', { start: 100 }));
  await board.book(job('zeta', { start: 145 }));
  const moved = await board.moveBatch([
    { id: 'zeta', revision: 1, press: 'press-a', start: 100 },
    { id: 'alpha', revision: 1, press: 'press-a', start: 145 },
  ]);
  assert.deepEqual(moved.map(({ id, revision }) => [id, revision]), [
    ['zeta', 2], ['alpha', 2],
  ]);
  assert.deepEqual((await board.list()).map(({ id }) => id), ['zeta', 'alpha']);
});

test('storage order does not change either list sort key', async () => {
  const store = new MemoryStore();
  const board = new Board(store, presses);
  await board.book(job('middle', { start: 300 }));
  await board.book(job('zeta', { start: 100 }));
  await board.book(job('alpha', { press: 'press-b', start: 100 }));
  const reopened = new Board(store, presses);
  assert.deepEqual((await reopened.list()).map(({ id }) => id), ['alpha', 'zeta', 'middle']);
});

test('the original write rejects and the queue keeps running after a save failure', async () => {
  const store = new MemoryStore();
  const board = new Board(store, presses);
  await board.book(job('first', { start: 100 }));
  const error = new Error('write refused');
  store.failNextWrite = error;
  const refused = board.moveBatch([
    { id: 'first', revision: 1, press: 'press-a', start: 200 },
  ]);
  await assert.rejects(refused, reason => reason === error);
  await board.book(job('next', { start: 200 }));
  assert.equal((await board.get('first'))?.start, 100);
});
