export const DAY_END = 1440;
export const DEFAULT_CLEANUP = 15;

export interface Placement {
  press: string;
  start: number;
}

export interface Booking extends Placement {
  id: string;
  label: string;
  run: number;
  cleanup?: number;
}

export interface Ticket extends Placement {
  id: string;
  label: string;
  run: number;
  cleanup: number;
  revision: number;
  canceled: boolean;
}

export interface ListOptions {
  press?: string;
  includeCanceled?: boolean;
}

export type BoardErrorCode =
  | 'invalid'
  | 'unknown'
  | 'canceled'
  | 'duplicate'
  | 'stale'
  | 'conflict'
  | 'snapshot';

export class BoardError extends Error {
  readonly code: BoardErrorCode;

  constructor(code: BoardErrorCode, message: string) {
    super(message);
    this.name = 'BoardError';
    this.code = code;
  }
}

export function compareId(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export function compareSchedule(left: Ticket, right: Ticket): number {
  return left.start - right.start || compareId(left.id, right.id);
}

export function validateText(value: string, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BoardError('invalid', `Expected a nonempty ${field}`);
  }
}

export function validatePlacement(
  ticket: Placement & Pick<Ticket, 'run' | 'cleanup'>,
  presses?: ReadonlySet<string>,
): void {
  validateText(ticket.press, 'press');
  if (presses && !presses.has(ticket.press)) {
    throw new BoardError('invalid', `Unknown press: ${ticket.press}`);
  }
  if (!Number.isInteger(ticket.start) || ticket.start < 0) {
    throw new BoardError('invalid', 'Start must be a nonnegative whole minute');
  }
  if (!Number.isInteger(ticket.run) || ticket.run <= 0) {
    throw new BoardError('invalid', 'Run must be a positive whole number of minutes');
  }
  if (!Number.isInteger(ticket.cleanup) || ticket.cleanup < 0) {
    throw new BoardError('invalid', 'Cleanup must be a nonnegative whole number of minutes');
  }
  if (ticket.start + ticket.run + ticket.cleanup > DAY_END) {
    throw new BoardError('invalid', 'Job extends past the end of the day');
  }
}

export function validateTicket(ticket: Ticket): void {
  validateText(ticket.id, 'ticket ID');
  validateText(ticket.label, 'label');
  validatePlacement(ticket);
  if (!Number.isSafeInteger(ticket.revision) || ticket.revision < 1) {
    throw new BoardError('invalid', 'Revision must be a positive safe integer');
  }
  if (typeof ticket.canceled !== 'boolean') {
    throw new BoardError('invalid', 'Canceled must be a boolean');
  }
}

export function createTicket(booking: Booking, presses: ReadonlySet<string>): Ticket {
  const ticket = {
    id: booking.id,
    label: booking.label,
    press: booking.press,
    start: booking.start,
    run: booking.run,
    cleanup: booking.cleanup ?? DEFAULT_CLEANUP,
    revision: 1,
    canceled: false,
  };
  validateText(ticket.id, 'ticket ID');
  validateText(ticket.label, 'label');
  validatePlacement(ticket, presses);
  return ticket;
}

export function requireActive(ticket: Ticket | undefined, id: string): Ticket {
  if (!ticket) {
    throw new BoardError('unknown', `Unknown ticket: ${id}`);
  }
  if (ticket.canceled) {
    throw new BoardError('canceled', `Ticket was canceled: ${id}`);
  }
  return ticket;
}

export function requireRevision(ticket: Ticket, expected: number): void {
  if (ticket.revision !== expected) {
    throw new BoardError('stale', `Ticket has changed: ${ticket.id}`);
  }
}

export function nextRevision(ticket: Ticket): number {
  const revision = ticket.revision + 1;
  if (!Number.isSafeInteger(revision)) {
    throw new BoardError('invalid', `Revision limit reached: ${ticket.id}`);
  }
  return revision;
}
