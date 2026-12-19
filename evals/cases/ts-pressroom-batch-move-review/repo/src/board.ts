import {
  BoardError,
  compareSchedule,
  createTicket,
  nextRevision,
  requireActive,
  requireRevision,
  validatePlacement,
  validateText,
  type Booking,
  type ListOptions,
  type Placement,
  type Ticket,
} from './model.ts';
import { assertAvailable } from './occupancy.ts';
import { decodeSnapshot, encodeSnapshot, type Tickets } from './snapshot.ts';
import type { SnapshotStore } from './store.ts';

interface WriteResult {
  ticket: Ticket;
  changed: boolean;
}

export class Board {
  readonly #store: SnapshotStore;
  readonly #presses: ReadonlySet<string>;
  #tail: Promise<void> = Promise.resolve();

  constructor(store: SnapshotStore, presses: Iterable<string>) {
    const configured = new Set(presses);
    for (const press of configured) validateText(press, 'press');
    this.#store = store;
    this.#presses = configured;
  }

  async list(options: ListOptions = {}): Promise<Ticket[]> {
    const tickets = await this.#load();
    return [...tickets.values()]
      .filter(ticket => options.includeCanceled || !ticket.canceled)
      .filter(ticket => options.press === undefined || ticket.press === options.press)
      .sort(compareSchedule);
  }

  async get(id: string): Promise<Ticket | undefined> {
    return (await this.#load()).get(id);
  }

  book(booking: Booking): Promise<Ticket> {
    const input = { ...booking };
    return this.#write(tickets => {
      const ticket = createTicket(input, this.#presses);
      if (tickets.has(ticket.id)) {
        throw new BoardError('duplicate', `ID already used: ${ticket.id}`);
      }
      assertAvailable(ticket, tickets.values());
      return { ticket, changed: true };
    });
  }

  move(id: string, revision: number, placement: Placement): Promise<Ticket> {
    const target = { press: placement.press, start: placement.start };
    return this.#write(tickets => {
      const current = requireActive(tickets.get(id), id);
      requireRevision(current, revision);
      const ticket = { ...current, ...target };
      validatePlacement(ticket, this.#presses);
      if (ticket.press === current.press && ticket.start === current.start) {
        return { ticket, changed: false };
      }
      assertAvailable(ticket, tickets.values());
      return { ticket: { ...ticket, revision: nextRevision(ticket) }, changed: true };
    });
  }

  cancel(id: string, revision: number): Promise<Ticket> {
    return this.#write(tickets => {
      const current = requireActive(tickets.get(id), id);
      requireRevision(current, revision);
      return {
        ticket: { ...current, canceled: true, revision: nextRevision(current) },
        changed: true,
      };
    });
  }

  async #load(): Promise<Tickets> {
    return decodeSnapshot(await this.#store.load());
  }

  #write(operation: (tickets: Tickets) => WriteResult): Promise<Ticket> {
    const result = this.#tail.then(async () => {
      const { ticket, changed } = await this.#apply(operation);
      return { ...ticket };
    });
    this.#tail = result.then(() => {}, () => {});
    return result;
  }

  async #apply(operation: (tickets: Tickets) => WriteResult): Promise<WriteResult> {
    const tickets = await this.#load();
    const result = operation(tickets);
    if (result.changed) {
      tickets.set(result.ticket.id, result.ticket);
      await this.#store.save(encodeSnapshot(tickets.values()));
    }
    return result;
  }
}
