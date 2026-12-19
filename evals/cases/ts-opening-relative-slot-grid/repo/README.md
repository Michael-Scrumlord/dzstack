# Daybook Windows

Daybook Windows is a small library for computing availability and finding appointment starts within a single day's opening window. All functions below are exported from `src/index.ts`.

## Time windows

A window has a `start` and an `end` in 24-hour `HH:MM` format. Windows are half-open, so an appointment can start when another ends or finish at closing. `24:00` is accepted as an end to represent midnight at the end of the day. Windows must have positive length and fit within one day.

`freeWindows(open, busy)` returns the available windows in chronological order. It clips busy windows to opening hours and coalesces busy windows that overlap or touch. The result describes continuous free time, before applying any rules about appointment start times.

## Finding an appointment

`findSlot(open, busy, { durationMinutes, stepMinutes, notBefore })` returns the earliest appointment that fits in a free window, or `null` if there is none. `durationMinutes` and `stepMinutes` are positive whole numbers. `stepMinutes` defaults to 15. The optional `notBefore` sets a lower bound on the start time for a search.

Allowed starts are spaced `stepMinutes` apart, counting from `open.start`. For example, a step of 20 on a schedule opening at 08:15 allows starts at 08:15, 08:35, and 08:55. The same grid applies throughout the opening window, even after a busy period or when `notBefore` skips earlier starts. This keeps repeated searches on the same schedule aligned. Choose `stepMinutes: 1` to allow a start at any whole minute.

```ts
import { findSlot } from './src/index.ts';

findSlot(
  { start: '08:15', end: '10:00' },
  [{ start: '08:30', end: '08:40' }],
  { durationMinutes: 25, stepMinutes: 20 },
);
// { start: '08:55', end: '09:20' }
```

## Tests

Use Node.js 24 and run `node --test` from the repository root. No dependencies or build step are needed.
