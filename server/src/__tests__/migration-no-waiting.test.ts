// The migration that starts the season of every group that was waiting for one
// (migrations/1797552000000_fourteen-no-waiting.sql), written straight in SQL with no server code
// in front. It reads the database's own clock, so the days here are counted from that clock.

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { MIGRATIONS_DIR } from '../migrate.js';
import { testDb, upSqlOf, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

const FILE = '1797552000000_fourteen-no-waiting.sql';
const content = readFileSync(path.join(MIGRATIONS_DIR, FILE), 'utf8');
const up = () => db.pglite.exec(upSqlOf(content));
const down = () => db.pglite.exec(content.slice(content.search(/^--\s*Down Migration/im)));

async function group(timeZone: string): Promise<string> {
  const id = randomUUID();
  await db.query('INSERT INTO groups (id, name, time_zone, created_at) VALUES ($1, $2, $3, now())', [id, 'Sunday League', timeZone]);
  return id;
}

type Given = Readonly<{ from: number; to: number; sessions?: number; forfeit?: string; added?: boolean }>;

/** A season of the group from `from` to `to`, in days from the group's own today; `added` by its owner, or the one it started with. */
async function season(groupId: string, given: Given): Promise<string> {
  const id = randomUUID();
  await db.query(
    `INSERT INTO seasons (id, group_id, starts_on, ends_on, sessions_target, forfeit, added_at)
     SELECT $1, g.id, (now() AT TIME ZONE g.time_zone)::date + $3::int, (now() AT TIME ZONE g.time_zone)::date + $4::int, $5, $6,
            CASE WHEN $7::boolean THEN now() END
       FROM groups g WHERE g.id = $2`,
    [id, groupId, given.from, given.to, given.sessions ?? null, given.forfeit ?? null, given.added ?? false],
  );
  return id;
}

/** The group's seasons in date order, in days from its own today. */
async function seasonsOf(groupId: string): Promise<readonly unknown[]> {
  const result = await db.query(
    `SELECT s.id, s.starts_on - (now() AT TIME ZONE g.time_zone)::date AS "from", s.ends_on - (now() AT TIME ZONE g.time_zone)::date AS "to",
            s.sessions_target AS sessions, s.forfeit
       FROM seasons s JOIN groups g ON g.id = s.group_id WHERE s.group_id = $1 ORDER BY s.starts_on`,
    [groupId],
  );
  return result.rows;
}

const none = { sessions: null, forfeit: null };

describe('the migration that lets no group wait', () => {
  beforeEach(down);

  it.each(['Europe/Lisbon', 'Pacific/Kiritimati', 'Pacific/Pago_Pago'])('starts a season to come today, on the clock of %s', async (zone) => {
    const g = await group(zone);
    const id = await season(g, { from: 16, to: 46, sessions: 20, forfeit: 'Last buys lunch' });
    await up();
    expect(await seasonsOf(g)).toEqual([{ id, from: 0, to: 46, sessions: 20, forfeit: 'Last buys lunch' }]);
  });

  it('lets a season be one day long, and takes such a one out again going down', async () => {
    const g = await group('Europe/Lisbon');
    await expect(season(g, { from: 0, to: 0 })).rejects.toMatchObject({ code: '23514' });
    await up();
    await season(g, { from: 0, to: 0 });
    const id = await season(g, { from: 1, to: 28 });
    await expect(season(g, { from: 40, to: 39 })).rejects.toMatchObject({ code: '23514' });
    await down();
    expect(await seasonsOf(g)).toEqual([{ id, from: 1, to: 28, ...none }]);
    await up();
  });

  it('never makes a season longer than 92 days', async () => {
    const g = await group('Europe/Lisbon');
    const id = await season(g, { from: 60, to: 151 });
    await up();
    expect(await seasonsOf(g)).toEqual([{ id, from: 0, to: 91, ...none }]);
  });

  it('makes one season of a running warm-up and the one to come, with the targets and the forfeit of the one to come', async () => {
    const g = await group('Europe/Lisbon');
    const warmUp = await season(g, { from: -1, to: 15, added: true });
    await season(g, { from: 16, to: 46, sessions: 20, forfeit: 'Last buys lunch' });
    await up();
    expect(await seasonsOf(g)).toEqual([{ id: warmUp, from: -1, to: 46, sessions: 20, forfeit: 'Last buys lunch' }]);
  });

  it('never touches a season the owner added after the first', async () => {
    const g = await group('Europe/Lisbon');
    const first = await season(g, { from: -10, to: 15, sessions: 12, forfeit: 'Last cooks' });
    const next = await season(g, { from: 16, to: 46, sessions: 20, forfeit: 'Last buys lunch', added: true });
    await up();
    expect(await seasonsOf(g)).toEqual([
      { id: first, from: -10, to: 15, sessions: 12, forfeit: 'Last cooks' },
      { id: next, from: 16, to: 46, sessions: 20, forfeit: 'Last buys lunch' },
    ]);
  });

  it('starts the one to come when the season before it has ended, and leaves a group that waits for nothing as it is', async () => {
    const waiting = await group('Europe/Lisbon');
    const ended = await season(waiting, { from: -10, to: -1, added: true });
    const toCome = await season(waiting, { from: 1, to: 20 });
    const running = await group('Europe/Lisbon');
    const now = await season(running, { from: -3, to: 24 });
    const over = await group('Europe/Lisbon');
    const last = await season(over, { from: -30, to: -2 });
    await up();
    expect(await seasonsOf(waiting)).toEqual([
      { id: ended, from: -10, to: -1, ...none },
      { id: toCome, from: 0, to: 20, ...none },
    ]);
    expect(await seasonsOf(running)).toEqual([{ id: now, from: -3, to: 24, ...none }]);
    expect(await seasonsOf(over)).toEqual([{ id: last, from: -30, to: -2, ...none }]);
  });
});
