// The database as the store sees it: a query, and a close. Production runs it on a pg Pool; the
// tests run the same SQL on an in-process Postgres (src/__tests__/support/pglite-db.ts). Every row
// read is checked with zod by the store, so both drivers give it the same rows. A transaction
// helper arrives with the first story that needs one.

import type pg from 'pg';

export type Row = Readonly<Record<string, unknown>>;

export interface Db {
  query(text: string, params?: readonly unknown[]): Promise<{ readonly rows: readonly Row[] }>;
  close(): Promise<void>;
}

export function pgDb(pool: pg.Pool): Db {
  return {
    query: async (text, params = []) => {
      const result = await pool.query(text, [...params]);
      return { rows: result.rows as Row[] };
    },
    close: () => pool.end(),
  };
}
