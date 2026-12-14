// The database as the stores see it: a query, a transaction, and a close. Production runs it on a
// pg Pool; the tests run the same SQL on an in-process Postgres (src/__tests__/support/pglite-db.ts).
// Every row read is checked with zod by the stores, so both drivers give them the same rows.
//
// A transaction runs `work` on one connection between BEGIN and COMMIT. Anything `work` throws
// rolls it back and is thrown on; a connection whose ROLLBACK fails is thrown away, never reused.

import type pg from 'pg';

export type Row = Readonly<Record<string, unknown>>;

export interface Queryable {
  query(text: string, params?: readonly unknown[]): Promise<{ readonly rows: readonly Row[] }>;
}

export interface Db extends Queryable {
  transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

function queryableOf(client: pg.PoolClient | pg.Pool): Queryable {
  return {
    query: async (text, params = []) => {
      const result = await client.query(text, [...params]);
      return { rows: result.rows as Row[] };
    },
  };
}

async function inTransaction<T>(pool: pg.Pool, work: (tx: Queryable) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken = false;
  try {
    await client.query('BEGIN');
    const result = await work(queryableOf(client));
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {
      broken = true; // the connection is released as broken below; the first error is thrown
    });
    throw error;
  } finally {
    client.release(broken);
  }
}

export function pgDb(pool: pg.Pool): Db {
  return {
    ...queryableOf(pool),
    transaction: (work) => inTransaction(pool, work),
    close: () => pool.end(),
  };
}
