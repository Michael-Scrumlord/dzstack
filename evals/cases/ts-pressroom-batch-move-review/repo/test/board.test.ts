import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Board } from '../src/board.ts';
import { job, MemoryStore } from './support.ts';

function setup() {
  const store = new MemoryStore();
  const board = new Board(store, ['press-a', 'press-b']);
  return { board, store };
}

test('bookings share endpoints and can run on different presses', async () => {
  const { board } = setup();
  const first = await board.book(job('menus'));
  assert.equal(first.cleanup, 15);
  assert.equal(first.revision, 1);

  await assert.rejects(board.book(job('cards', { start: 524 })), { code: 'conflict' });
  await board.book(job('cards', { start: 525, cleanup: 0 }));
  await board.book(job('flyers', { start: 555 }));
  await board.book(job('covers', { press: 'press-b' }));
  assert.deepEqual(
    (await board.list()).map(ticket => ticket.id),
    ['covers', 'menus', 'cards', 'flyers'],
  );
  assert.deepEqual(
    (await board.list({ press: 'press-b' })).map(ticket => ticket.id),
    ['covers'],
  );
});

test('a failed move leaves the ticket where it was', async () => {
  const { board, store } = setup();
  const menus = await board.book(job('menus'));
  await board.book(job('cards', { start: 525 }));
  const before = store.document;

  await assert.rejects(
    board.move(menus.id, 1, { press: 'press-a', start: 510 }),
    { code: 'conflict' },
  );
  assert.equal(store.document, before);
  assert.deepEqual(await board.get(menus.id), menus);

  const moved = await board.move(menus.id, 1, { press: 'press-b', start: 510 });
  assert.equal(moved.revision, 2);
  assert.equal(moved.press, 'press-b');
  assert.equal(moved.start, 510);
  assert.equal(moved.run, menus.run);
  assert.equal(moved.cleanup, menus.cleanup);
  await assert.rejects(
    board.move(menus.id, 1, { press: 'press-b', start: 600 }),
    { code: 'stale' },
  );
});

test('an unchanged move does not write or increment its revision', async () => {
  const { board, store } = setup();
  const ticket = await board.book(job('menus'));
  const result = await board.move('menus', 1, { press: 'press-a', start: 480 });
  assert.deepEqual(result, ticket);
  assert.equal(store.writes, 1);
});

test('a cancellation keeps the ticket but frees the booking interval', async () => {
  const { board } = setup();
  await board.book(job('menus'));
  const canceled = await board.cancel('menus', 1);
  assert.equal(canceled.canceled, true);
  assert.equal(canceled.revision, 2);
  assert.deepEqual(await board.get('menus'), canceled);
  assert.deepEqual(await board.list(), []);
  await board.book(job('cards'));
  await assert.rejects(board.book(job('menus', { start: 600 })), { code: 'duplicate' });
  await assert.rejects(
    board.move('menus', 2, { press: 'press-b', start: 600 }),
    { code: 'canceled' },
  );
  assert.deepEqual(
    (await board.list({ includeCanceled: true })).map(ticket => ticket.id),
    ['cards', 'menus'],
  );
});

test('validates the configured press and the production-day boundary', async () => {
  const { board } = setup();
  await assert.rejects(board.book(job('late', { start: 1396 })), { code: 'invalid' });
  await assert.rejects(board.book(job('other', { press: 'press-c' })), { code: 'invalid' });
  await assert.rejects(board.book(job('empty', { run: 0 })), { code: 'invalid' });
  await assert.rejects(board.book(job('fractional', { start: 22.5 })), { code: 'invalid' });
  await board.book(job('last', { start: 1395 }));
  assert.equal((await board.list()).length, 1);
});

test('returned records do not alias later reads', async () => {
  const { board } = setup();
  const ticket = await board.book(job('menus'));
  ticket.start = 0;
  const [listed] = await board.list();
  assert.equal(listed.start, 480);
  listed.label = 'changed';
  assert.equal((await board.get('menus'))?.label, 'Job menus');
});

test('overlapping writes are handled in call order', async () => {
  const { board } = setup();
  const first = board.book(job('menus'));
  const second = board.book(job('cards'));
  const probableConflict = assert.rejects(second, { code: 'conflict' });
  await first;
  await probableConflict;
  assert.deepEqual((await board.list()).map(ticket => ticket.id), ['menus']);
});

test('a rejected save leaves later writes usable', async () => {
  const { board, store } = setup();
  const failure = new Error('disk unavailable');
  store.failNextWrite = failure;
  const first = board.book(job('menus'));
  const second = board.book(job('cards'));
  await assert.rejects(first, { message: failure.message });
  await second;
  assert.deepEqual((await board.list()).map(ticket => ticket.id), ['cards']);
});
