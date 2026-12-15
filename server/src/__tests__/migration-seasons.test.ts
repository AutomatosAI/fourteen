// The migration of a season that starts any day (migrations/1797206400006_fourteen-seasons.sql),
// written straight in SQL with no server code in front: season_on, the one definition of a
// group's current season on a day; the `season` line, once a season and naming no member; and its
// Down migration, which puts back one season a group and keeps the season each group started with.

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { MIGRATIONS_DIR } from '../migrate.js';
import { newPersonId } from '../people/ids.js';
import { testDb, upSqlOf, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

const FILE = '1797206400006_fourteen-seasons.sql';
const AT = new Date('2026-12-13T10:00:00.000Z');

const sqlOf = (): string => readFileSync(path.join(MIGRATIONS_DIR, FILE), 'utf8');
const downSqlOf = (content: string): string => content.slice(content.search(/^--\s*Down Migration/im));

async function group(): Promise<string> {
  const id = randomUUID();
  await db.query('INSERT INTO groups (id, name, time_zone, created_at) VALUES ($1, $2, $3, $4)', [id, 'Sunday League', 'Europe/Lisbon', AT]);
  return id;
}

async function season(groupId: string, startsOn: string, endsOn: string, addedAt: Date | null = null): Promise<string> {
  const id = randomUUID();
  await db.query('INSERT INTO seasons (id, group_id, starts_on, ends_on, added_at) VALUES ($1, $2, $3, $4, $5)', [
    id,
    groupId,
    startsOn,
    endsOn,
    addedAt,
  ]);
  return id;
}

async function currentOn(groupId: string, day: string): Promise<string | null> {
  const result = await db.query('SELECT season_on($1, $2::date) AS id', [groupId, day]);
  return (result.rows[0] as { id: string | null }).id;
}

const seasonLine = (groupId: string, day: string | null) =>
  db.query("INSERT INTO chat_events (id, group_id, type, day, data, created_at) VALUES ($1, $2, 'season', $3, $4, $5)", [
    randomUUID(),
    groupId,
    day,
    { startsOn: day, endsOn: day },
    AT,
  ]);

describe('season_on', () => {
  it('is the season holding the day, else the earliest to come, else the last that ended', async () => {
    const g = await group();
    expect(await currentOn(g, '2027-01-01')).toBeNull();
    const december = await season(g, '2026-12-13', '2026-12-26', AT);
    const january = await season(g, '2027-01-01', '2027-01-31');
    const march = await season(g, '2027-03-01', '2027-03-28', AT);
    expect(await currentOn(g, '2026-12-01')).toBe(december);
    expect(await currentOn(g, '2026-12-26')).toBe(december);
    expect(await currentOn(g, '2026-12-27')).toBe(january);
    expect(await currentOn(g, '2027-01-31')).toBe(january);
    expect(await currentOn(g, '2027-02-01')).toBe(march);
    expect(await currentOn(g, '2027-04-01')).toBe(march);
    expect(await currentOn(await group(), '2027-01-01')).toBeNull();
  });
});

describe('the season line', () => {
  it('is written once a season, with its day, and names no member', async () => {
    const g = await group();
    await seasonLine(g, '2027-01-01');
    await expect(seasonLine(g, '2027-01-01')).rejects.toMatchObject({ code: '23505' });
    await expect(seasonLine(g, null)).rejects.toMatchObject({ code: '23514' });
    await seasonLine(g, '2027-02-01');
    expect((await db.query("SELECT member_id FROM chat_events WHERE type = 'season'")).rows).toEqual([{ member_id: null }, { member_id: null }]);
  });
});

describe('added_by', () => {
  it('names the owner who added a season, and goes null when that person is deleted', async () => {
    const g = await group();
    const personId = newPersonId();
    await db.query('INSERT INTO people (id, clerk_user_id) VALUES ($1, $2)', [personId, 'user_added1']);
    const id = await season(g, '2026-12-13', '2026-12-31', AT);
    await db.query('UPDATE seasons SET added_by = $2 WHERE id = $1', [id, personId]);
    await db.query('DELETE FROM people WHERE id = $1', [personId]);
    expect((await db.query('SELECT added_by FROM seasons WHERE id = $1', [id])).rows).toEqual([{ added_by: null }]);
  });
});

describe('the Down migration', () => {
  it('drops the added seasons and their lines, keeps the first, and puts back one season a group', async () => {
    const g = await group();
    const first = await season(g, '2027-01-01', '2027-01-31');
    await season(g, '2026-12-13', '2026-12-31', AT);
    await seasonLine(g, '2026-12-13');
    const content = sqlOf();
    await db.pglite.exec(downSqlOf(content));
    expect((await db.query('SELECT id FROM seasons')).rows).toEqual([{ id: first }]);
    expect((await db.query('SELECT 1 FROM chat_events')).rows).toEqual([]);
    const second = db.query('INSERT INTO seasons (id, group_id, starts_on, ends_on) VALUES ($1, $2, $3, $4)', [
      randomUUID(),
      g,
      '2027-03-01',
      '2027-03-28',
    ]);
    await expect(second).rejects.toMatchObject({ code: '23505', constraint: 'seasons_group_id_key' });
    await db.pglite.exec(upSqlOf(content));
    expect(await currentOn(g, '2026-12-01')).toBe(first);
  });
});
