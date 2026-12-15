// Where the pictures' bytes are kept: one small port, so an object store can take Postgres's place
// later with nothing else changing. ONE implementation for now: Postgres, its own table
// (photo_blobs), so no new service or secret is needed.
//
// In Postgres a picture also goes when the row that holds its key goes (the triggers on photos and
// report_pictures), so a cascade from a person, a membership, a group or a check-in never leaves
// bytes behind. An object store has no such trigger: replacing this one means the deletes in
// photos/store.ts call deleteMany with the keys they remove, and a sweep deletes any key no row
// holds. The bytes are never logged.

import { z } from 'zod';

import type { Db, Queryable } from '../people/db.js';

export interface PhotoBlobs {
  /** Keeps the bytes under a key; a second put of the same key keeps the first. */
  put(key: string, bytes: Buffer, q?: Queryable): Promise<void>;
  /** The bytes, or null when none are kept under the key. */
  read(key: string, q?: Queryable): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
  deleteMany(keys: readonly string[]): Promise<void>;
}

const BytesRow = z.object({ bytes: z.instanceof(Uint8Array) });

export function createPostgresBlobs(db: Db): PhotoBlobs {
  return Object.freeze({
    put: async (key: string, bytes: Buffer, q: Queryable = db): Promise<void> => {
      await q.query(
        'INSERT INTO photo_blobs (key, bytes) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING',
        [key, bytes],
      );
    },
    read: async (key: string, q: Queryable = db): Promise<Buffer | null> => {
      const result = await q.query('SELECT bytes FROM photo_blobs WHERE key = $1', [key]);
      const [row] = result.rows;
      if (row === undefined) return null;
      const { bytes } = BytesRow.parse(row);
      return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    },
    delete: async (key: string): Promise<void> => {
      await db.query('DELETE FROM photo_blobs WHERE key = $1', [key]);
    },
    deleteMany: async (keys: readonly string[]): Promise<void> => {
      if (keys.length === 0) return;
      await db.query('DELETE FROM photo_blobs WHERE key = ANY($1::uuid[])', [[...keys]]);
    },
  });
}
