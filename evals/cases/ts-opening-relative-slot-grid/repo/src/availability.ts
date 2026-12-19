import { formatWindow, parseWindow } from './clock.ts';
import type { ClockWindow, MinuteWindow } from './clock.ts';

/**
 * Walks the complement of the busy windows, clipped to the opening window.
 * The sorted working array leaves the caller's booking order intact.
 * Passing minute offsets through to the booking search avoids formatting gaps
 * that the search may skip.
 */
export function* availableMinutes(
  open: MinuteWindow,
  busy: readonly ClockWindow[],
): Generator<MinuteWindow> {
  const blocked = busy.map(parseWindow)
    .filter(window => window.start < open.end && window.end > open.start)
    .sort((left, right) => left.start - right.start);

  let cursor = open.start;
  for (const window of blocked) {
    if (window.start > cursor) {
      yield { start: cursor, end: window.start };
    }

    // The cursor follows the union of the blocked windows, including overlap.
    cursor = Math.max(cursor, window.end);
    if (cursor >= open.end) {
      return;
    }
  }

  if (cursor < open.end) {
    yield { start: cursor, end: open.end };
  }
}

/**
 * Returns continuous free windows in chronological order.
 * Callers can display these directly without choosing a booking step.
 */
export function freeWindows(
  open: ClockWindow,
  busy: readonly ClockWindow[],
): ClockWindow[] {
  return Array.from(availableMinutes(parseWindow(open), busy), formatWindow);
}
