import { BoardError, type Ticket } from './model.ts';

export interface Interval {
  id: string;
  press: string;
  start: number;
  end: number;
}

export function occupiedBy(ticket: Ticket): Interval {
  return {
    id: ticket.id,
    press: ticket.press,
    start: ticket.start,
    end: ticket.start + ticket.run + ticket.cleanup,
  };
}

export function overlaps(left: Interval, right: Interval): boolean {
  return left.press === right.press && left.start < right.end && right.start < left.end;
}

export function assertAvailable(candidate: Ticket, tickets: Iterable<Ticket>): void {
  const target = occupiedBy(candidate);
  for (const ticket of tickets) {
    if (ticket.canceled || ticket.id === candidate.id) continue;
    if (overlaps(target, occupiedBy(ticket))) {
      throw new BoardError('conflict', `Tickets overlap: ${candidate.id}, ${ticket.id}`);
    }
  }
}
