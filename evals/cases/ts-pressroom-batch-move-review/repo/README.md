# Pressroom

Pressroom is the scheduling board for a small print shop. Each board has a set
of presses. Operators book print jobs on those presses and leave time for
cleaning before the next run. The front desk opens a board over a snapshot
file. The library does not need a database or a network connection.

Run the tests with Node 24 and `node --test` from this directory.

## Booking jobs

```ts
import { Board } from './src/board.ts';
import { FileSnapshotStore } from './src/store.ts';

const board = new Board(
  new FileSnapshotStore('./monday.json'),
  ['press-a', 'press-b'],
);
const ticket = await board.book({
  id: 'menus',
  label: 'Lunch menus',
  press: 'press-a',
  start: 480,
  run: 45,
});
await board.move(ticket.id, ticket.revision, { press: 'press-b', start: 495 });
console.log(await board.list());
```

The board uses integer minutes from the start of a production day. A job
occupies its press over the half-open interval
`[start, start + run + cleanup)`. A following job may start at that upper
bound. Cleanup defaults to 15 minutes when omitted from a booking. Explicit
zero means no cleanup. A job keeps its run and cleanup durations when moved.
Both the run and cleanup must fit within the day, whose upper bound is 1440.
Presses are independent, and canceled jobs release their intervals immediately.
Canceled IDs stay in the snapshot and cannot be reused.

`list()` returns active tickets ordered by start and then by ID (string
comparison). `list({ press })` filters to one press.
`list({ includeCanceled: true })` includes historical tickets.
`get(id)` returns a single ticket, including a canceled one, or `undefined`.
Returned tickets are detached from board state.

## Writes and revisions

A newly booked ticket has revision 1. Moves and cancellations take the
revision the caller saw. Each actual change increments the ticket revision
once. An unchanged move with a current revision succeeds without incrementing
it. Even an unchanged request must reject a stale revision so the caller can
refresh. A canceled ticket cannot be moved or canceled again.

A single Board is the writer for a given snapshot. Callers can issue writes
without waiting for earlier requests. The board processes writes in call
order. Each write validates against the last successfully committed state
as of its turn. A failed operation leaves the board unchanged and subsequent
writes can proceed. Snapshot reads see fully committed documents.

## Snapshot files

A missing file is an empty board. Deployed files have this shape.

```json
{
  "version": 1,
  "tickets": [
    {
      "id": "menus",
      "label": "Lunch menus",
      "press": "press-a",
      "start": 480,
      "run": 45,
      "revision": 2,
      "canceled": false
    }
  ]
}
```

Old version 1 files can omit `cleanup`. Such tickets have 15 minutes of
cleanup, including after they are loaded and saved again. A stored zero means
zero. The example ticket occupies the press until minute 540. Snapshot row
order carries no meaning. Readers reject unsupported versions and invalid
tickets. The shop copies snapshot files between installations, so existing
documents must keep their meaning when the writer changes format.
