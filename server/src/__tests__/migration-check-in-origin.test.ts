// The migration that keeps where a health check-in was read (migrations/
// 1798070400000_fourteen-check-in-origin.sql), written straight in SQL with no server code in front:
// rows written before it are as they were, with no origin, and it goes down and up again.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { MIGRATIONS_DIR } from '../migrate.js';
import { harness } from './support/harness.js';
import { testDb, upSqlOf, type TestDb } from './support/pglite-db.js';
import { seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

const content = readFileSync(path.join(MIGRATIONS_DIR, '1798070400000_fourteen-check-in-origin.sql'), 'utf8');
const up = () => db.pglite.exec(upSqlOf(content));
const down = () => db.pglite.exec(content.slice(content.search(/^--\s*Down Migration/im)));

const COLUMNS = 'day::text AS day, source, minutes';

async function insert(day: string, source: string, more: Readonly<{ origin?: string; typed?: object }> = {}): Promise<void> {
  const extra = Object.entries(more);
  const names = ['member_id', 'day', 'started_at', 'minutes', 'type', 'source', 'recorded_at', ...extra.map(([name]) => name)];
  const values = ['(SELECT id FROM members LIMIT 1)', '$1', 'now()', '30', "'run'", '$2', 'now()', ...extra.map((_, index) => `$${String(index + 3)}`)];
  await db.query(`INSERT INTO check_ins (${names.join(', ')}) VALUES (${values.join(', ')})`, [
    day,
    source,
    ...extra.map(([, value]) => (typeof value === 'string' ? value : JSON.stringify(value))),
  ]);
}

describe('the migration that keeps where a check-in was read', () => {
  beforeEach(async () => {
    const h = await harness(db);
    setClock(h, '2027-01-04T10:00:00Z');
    await seasonGroup(h);
  });

  it('leaves every row written before it as it was, with no origin, up and down again', async () => {
    await down();
    await insert('2027-01-04', 'health');
    await insert('2027-01-05', 'manual');
    const before = (await db.query(`SELECT ${COLUMNS} FROM check_ins ORDER BY day`)).rows;
    await up();
    expect((await db.query(`SELECT ${COLUMNS} FROM check_ins ORDER BY day`)).rows).toEqual(before);
    expect((await db.query('SELECT DISTINCT origin, typed FROM check_ins')).rows).toEqual([{ origin: null, typed: null }]);
    await down();
    expect((await db.query(`SELECT ${COLUMNS} FROM check_ins ORDER BY day`)).rows).toEqual(before);
    await up();
  });

  it('takes an origin only on a health check-in, one it knows, and a typed session only under one', async () => {
    await insert('2027-01-04', 'health', { origin: 'health_connect', typed: { startedAt: 0, minutes: 30, type: 'run' } });
    const refused = { code: '23514' };
    await expect(insert('2027-01-05', 'manual', { origin: 'health_connect' })).rejects.toMatchObject(refused);
    await expect(insert('2027-01-05', 'health', { origin: 'apple' })).rejects.toMatchObject(refused);
    await expect(insert('2027-01-05', 'health', { typed: { startedAt: 0 } })).rejects.toMatchObject(refused);
  });
});
