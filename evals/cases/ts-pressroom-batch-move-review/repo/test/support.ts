import type { Booking } from '../src/model.ts';
import type { SnapshotStore } from '../src/store.ts';

export class MemoryStore implements SnapshotStore {
  document?: string;
  writes = 0;
  failNextWrite?: Error;

  constructor(document?: string) {
    this.document = document;
  }

  async load(): Promise<string | undefined> {
    return this.document;
  }

  async save(document: string): Promise<void> {
    if (this.failNextWrite) {
      const error = this.failNextWrite;
      this.failNextWrite = undefined;
      throw error;
    }
    this.document = document;
    this.writes++;
  }
}

export function job(id: string, fields: Partial<Booking> = {}): Booking {
  return {
    id,
    label: `Job ${id}`,
    press: 'press-a',
    start: 480,
    run: 30,
    ...fields,
  };
}
