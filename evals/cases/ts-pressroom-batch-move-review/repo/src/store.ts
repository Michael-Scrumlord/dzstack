import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export interface SnapshotStore {
  load(): Promise<string | undefined>;
  save(document: string): Promise<void>;
}

function hasCode(error: unknown, code: string): boolean {
  return error instanceof Error && 'code' in error && error.code === code;
}

// Keep the staging file on the same filesystem as the destination.
export class FileSnapshotStore implements SnapshotStore {
  readonly #path: string;

  constructor(path: string) {
    this.#path = path;
  }

  async load(): Promise<string | undefined> {
    try {
      return await readFile(this.#path, 'utf8');
    } catch (error) {
      if (hasCode(error, 'ENOENT')) return undefined;
      throw error;
    }
  }

  async save(document: string): Promise<void> {
    const staging = await mkdtemp(join(dirname(this.#path), '.pressroom-'));
    try {
      const file = join(staging, 'snapshot.json');
      await writeFile(file, document, 'utf8');
      await rename(file, this.#path);
    } finally {
      // A housekeeping failure after rename must not report a failed write.
      await rm(staging, { recursive: true, force: true }).catch(() => {});
    }
  }
}
