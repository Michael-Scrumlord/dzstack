import { availableMinutes } from './availability.ts';
import { formatWindow, parseClock, parseWindow } from './clock.ts';
import type { ClockWindow } from './clock.ts';

const DEFAULT_STEP_MINUTES = 15;

export interface SlotOptions {
  /** Length of the appointment in whole minutes. */
  durationMinutes: number;
  /** Distance in minutes between permitted starts, measured from opening. */
  stepMinutes?: number;
  /** Earliest acceptable time in this search, inclusive. */
  notBefore?: string;
}

function validateMinutes(name: string, value: number): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive whole number`);
  }
}

/**
 * Finds the earliest start on the opening window's grid that leaves enough
 * continuous time for the full appointment. An appointment may end at the
 * upper boundary of its free window.
 */
export function findSlot(
  open: ClockWindow,
  busy: readonly ClockWindow[],
  options: SlotOptions,
): ClockWindow | null {
  const {
    durationMinutes,
    stepMinutes = DEFAULT_STEP_MINUTES,
    notBefore,
  } = options;
  validateMinutes('durationMinutes', durationMinutes);
  validateMinutes('stepMinutes', stepMinutes);

  const opening = parseWindow(open);
  const searchStart = notBefore === undefined
    ? opening.start
    : parseClock(notBefore);

  for (const gap of availableMinutes(opening, busy)) {
    const firstPossible = Math.max(gap.start, searchStart);
    // Keep starts on the original grid when a booking interrupts availability.
    const stepsFromOpening = Math.ceil((firstPossible - opening.start) / stepMinutes);
    const start = opening.start + stepsFromOpening * stepMinutes;
    const end = start + durationMinutes;
    if (end <= gap.end) {
      return formatWindow({ start, end });
    }
  }

  return null;
}
