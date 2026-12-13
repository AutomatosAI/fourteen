// The database's own guards on the season's days, in SQL with no server code in front: targets kept
// from a Monday, one dry answer and one check-in a member a day, the check-in's shape, and what
// deleting a membership row does today (its days go with it; leaving keeps them).

import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { testDb, type TestDb } from '../../__tests__/support/pglite-db.js';
import { newPersonId } from '../../people/ids.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

const AT = new Date('2027-01-17T10:00:00.000Z');

async function member(): Promise<string> {
  const personId = newPersonId();
  const groupId = randomUUID();
  const memberId = randomUUID();
  await db.query('INSERT INTO people (id, clerk_user_id, display_name) VALUES ($1, $2, $3)', [personId, `user_${randomUUID().slice(0, 8)}`, 'Sam']);
  await db.query('INSERT INTO groups (id, name, time_zone, created_at) VALUES ($1, $2, $3, $4)', [groupId, 'Lads', 'Europe/Lisbon', AT]);
  await db.query(`INSERT INTO members (id, group_id, person_id, role, joined_at) VALUES ($1, $2, $3, 'owner', $4)`, [memberId, groupId, personId, AT]);
  return memberId;
}

const codeOf = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => (error as { code?: string; constraint?: string }).constraint ?? (error as { code?: string }).code,
  );

const checkIn = (memberId: string, overrides: Readonly<Record<string, unknown>> = {}) => {
  const row = { day: '2027-01-17', minutes: 40, type: 'run', source: 'manual', ...overrides };
  return db.query(
    `INSERT INTO check_ins (member_id, day, started_at, minutes, type, source, recorded_at) VALUES ($1, $2, $3, $4, $5, $6, $3)`,
    [memberId, row.day, AT, row.minutes, row.type, row.source],
  );
};

describe('member_targets', () => {
  it('keeps targets from a Monday, 1 to 7 sessions a week', async () => {
    const id = await member();
    const set = (monday: string, sessions: number) =>
      db.query('INSERT INTO member_targets (member_id, from_monday, sessions_a_week, dry, set_at) VALUES ($1, $2, $3, true, $4)', [id, monday, sessions, AT]);
    expect(await codeOf(set('2027-01-11', 3))).toBeNull();
    expect(await codeOf(set('2027-01-12', 3))).toBe('member_targets_from_a_monday');
    expect(await codeOf(set('2027-01-18', 8))).toBe('member_targets_sessions_range');
    expect(await codeOf(set('2027-01-11', 4))).toBe('member_targets_pkey');
  });
});

describe('dry_days and check_ins', () => {
  it('hold one answer and one check-in a member a day, of a known kind', async () => {
    const id = await member();
    const answer = (value: string) =>
      db.query('INSERT INTO dry_days (member_id, day, answer, answered_at) VALUES ($1, $2, $3, $4)', [id, '2027-01-17', value, AT]);
    expect(await codeOf(answer('maybe'))).toBe('dry_days_answer_known');
    expect(await codeOf(answer('dry'))).toBeNull();
    expect(await codeOf(answer('drink'))).toBe('dry_days_pkey');
    expect(await codeOf(checkIn(id))).toBeNull();
    expect(await codeOf(checkIn(id))).toBe('check_ins_pkey');
    expect(await codeOf(checkIn(id, { day: '2027-01-16', minutes: 19 }))).toBe('check_ins_minutes_range');
    expect(await codeOf(checkIn(id, { day: '2027-01-16', type: 'golf' }))).toBe('check_ins_type_known');
    expect(await codeOf(checkIn(id, { day: '2027-01-16', source: 'watch' }))).toBe('check_ins_source_known');
  });

  it('have no column for a weight, a place, a route or a heart rate', async () => {
    const columns = await db.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name IN ('check_ins', 'dry_days', 'member_targets')`,
    );
    const names = columns.rows.map((row) => String(row.column_name));
    expect(names.filter((name) => /weight|kg|place|lat|lon|route|heart|bpm|location/i.test(name))).toEqual([]);
  });

  it('go with a deleted membership, and stay when the member leaves', async () => {
    const id = await member();
    await checkIn(id);
    await db.query('UPDATE members SET left_at = $2 WHERE id = $1', [id, AT]);
    expect((await db.query('SELECT count(*)::int AS n FROM check_ins')).rows[0]).toEqual({ n: 1 });
    await db.query('DELETE FROM members WHERE id = $1', [id]);
    expect((await db.query('SELECT count(*)::int AS n FROM check_ins')).rows[0]).toEqual({ n: 0 });
  });
});
