const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;

/** A half-open interval within one day, expressed in local clock time. */
export interface ClockWindow {
  start: string;
  end: string;
}

/** Internal representation using minute offsets from midnight. */
export interface MinuteWindow {
  start: number;
  end: number;
}

export function parseClock(value: string, allowDayEnd = false): number {
  if (typeof value !== 'string' || value.length !== 5 || !/^\d{2}:\d{2}$/.test(value)) {
    throw new RangeError(`Expected a clock time in HH:MM format: ${value}`);
  }

  const hours = Number(value.slice(0, 2));
  const minutes = Number(value.slice(3));
  if (hours === 24 && minutes === 0 && allowDayEnd) {
    return MINUTES_PER_DAY;
  }
  if (hours >= 24 || minutes >= MINUTES_PER_HOUR) {
    throw new RangeError(`Clock time is outside the day: ${value}`);
  }
  return hours * MINUTES_PER_HOUR + minutes;
}

export function parseWindow(window: ClockWindow): MinuteWindow {
  const start = parseClock(window.start);
  const end = parseClock(window.end, true);
  if (end <= start) {
    throw new RangeError('A window must end after it starts');
  }
  return { start, end };
}

function formatClock(value: number): string {
  const hours = Math.floor(value / MINUTES_PER_HOUR);
  const minutes = value % MINUTES_PER_HOUR;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function formatWindow(window: MinuteWindow): ClockWindow {
  return { start: formatClock(window.start), end: formatClock(window.end) };
}
