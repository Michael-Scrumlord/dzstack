import { BoardError, DEFAULT_CLEANUP, validateTicket, type Ticket } from './model.ts';

export type Tickets = Map<string, Ticket>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function decodeTicket(row: unknown): Ticket {
  if (!isRecord(row)) {
    throw new BoardError('snapshot', 'Expected a ticket object');
  }
  const ticket = {
    id: row.id,
    label: row.label,
    press: row.press,
    start: row.start,
    run: row.run,
    cleanup: row.cleanup === undefined ? DEFAULT_CLEANUP : row.cleanup,
    revision: row.revision,
    canceled: row.canceled,
  } as Ticket;
  validateTicket(ticket);
  return ticket;
}

export function decodeSnapshot(document: string | undefined): Tickets {
  if (document === undefined) return new Map();

  let data: unknown;
  try {
    data = JSON.parse(document);
  } catch {
    throw new BoardError('snapshot', 'Snapshot is not valid JSON');
  }
  if (!isRecord(data) || data.version !== 1 || !Array.isArray(data.tickets)) {
    throw new BoardError('snapshot', 'Unsupported snapshot format');
  }

  const tickets: Tickets = new Map();
  for (const row of data.tickets) {
    const ticket = decodeTicket(row);
    if (tickets.has(ticket.id)) {
      throw new BoardError('snapshot', `Duplicate stored ID: ${ticket.id}`);
    }
    tickets.set(ticket.id, ticket);
  }
  return tickets;
}

export function encodeSnapshot(tickets: Iterable<Ticket>): string {
  return JSON.stringify({ version: 1, tickets: [...tickets] }, null, 2) + '\n';
}
