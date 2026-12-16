// The database's own guards on groups, members, seasons, invites and consents, written straight in
// SQL with no server code in front: each refuses what the server never writes.

import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { testDb, type TestDb } from '../../__tests__/support/pglite-db.js';
import { newPersonId } from '../../people/ids.js';
import { GroupRefusal, refusalOf } from '../refusal.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

const AT = new Date('2026-12-13T10:00:00.000Z');

async function person(name: string | null = 'Sam'): Promise<string> {
  const id = newPersonId();
  await db.query('INSERT INTO people (id, clerk_user_id, display_name) VALUES ($1, $2, $3)', [id, `user_${randomUUID().slice(0, 8)}`, name]);
  return id;
}

async function group(name = 'Sunday League'): Promise<string> {
  const id = randomUUID();
  await db.query('INSERT INTO groups (id, name, time_zone, created_at) VALUES ($1, $2, $3, $4)', [id, name, 'Europe/Lisbon', AT]);
  return id;
}

const member = (groupId: string, personId: string, role = 'member') =>
  db.query('INSERT INTO members (id, group_id, person_id, role, joined_at) VALUES ($1, $2, $3, $4, $5)', [
    randomUUID(),
    groupId,
    personId,
    role,
    AT,
  ]);

const errorOf = async (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => error as { code?: string; constraint?: string },
  );

describe('members', () => {
  it('holds 20 current members a group, and refuses the 21st by the cap', async () => {
    const g = await group();
    for (let i = 0; i < 20; i += 1) await member(g, await person(`Mate ${i}`), i === 0 ? 'owner' : 'member');
    const error = await errorOf(member(g, await person('Late')));
    expect(error).toMatchObject({ code: '23514', constraint: 'members_group_cap' });
    expect(refusalOf(error)).toEqual(new GroupRefusal('group_full'));
  });

  it('puts a person in a group once, in at most 5 groups, and gives a group one owner', async () => {
    const [a, b] = [await group(), await group('Other')];
    const sam = await person();
    await member(a, sam, 'owner');
    const again = await errorOf(member(a, sam));
    expect(again).toMatchObject({ code: '23505', constraint: 'members_one_current_membership' });
    expect((refusalOf(again) as GroupRefusal).reason).toBe('already_in_group');
    await member(b, sam);
    for (const name of ['Third', 'Fourth', 'Fifth']) await member(await group(name), sam);
    const sixth = await errorOf(member(await group('Sixth'), sam));
    expect(sixth).toMatchObject({ code: '23514', constraint: 'members_person_cap' });
    expect((refusalOf(sixth) as GroupRefusal).reason).toBe('too_many_groups');
    await db.query('UPDATE members SET left_at = $2 WHERE group_id = $1 AND person_id = $3', [b, AT, sam]);
    expect(await errorOf(member(await group('Sixth again'), sam))).toBeNull();
    const other = new Error('a fault');
    expect(refusalOf(other)).toBe(other);
    expect(await errorOf(member(a, await person('Ana'), 'owner'))).toMatchObject({ code: '23505' });
    expect(await errorOf(member(a, await person('Bea'), 'boss'))).toMatchObject({ code: '23514' });
  });
});

describe('groups and seasons', () => {
  it('refuses a name or a zone the server never writes', async () => {
    for (const name of ['', ' Sunday', 'x'.repeat(41), 'a\nb']) expect(await errorOf(group(name))).toMatchObject({ code: '23514' });
    const bad = db.query('INSERT INTO groups (id, name, time_zone, created_at) VALUES ($1, $2, $3, $4)', [randomUUID(), 'A', '../etc', AT]);
    expect(await errorOf(bad)).toMatchObject({ code: '23514' });
  });

  it('refuses a season of the wrong length, a target out of range, a forfeit too long, and a season that shares a day', async () => {
    const g = await group();
    const season = (starts: string, ends: string, sessions: number | null = null, forfeit: string | null = null) =>
      db.query(
        'INSERT INTO seasons (id, group_id, starts_on, ends_on, sessions_target, forfeit) VALUES ($1, $2, $3, $4, $5, $6)',
        [randomUUID(), g, starts, ends, sessions, forfeit],
      );
    expect(await errorOf(season('2027-01-01', '2026-12-31'))).toMatchObject({ code: '23514' });
    expect(await errorOf(season('2027-01-01', '2027-04-03'))).toMatchObject({ code: '23514' });
    expect(await errorOf(season('2027-01-01', '2027-01-31', 0))).toMatchObject({ code: '23514' });
    expect(await errorOf(season('2027-01-01', '2027-01-31', 1841))).toMatchObject({ code: '23514' });
    expect(await errorOf(season('2027-01-01', '2027-01-31', null, 'x'.repeat(121)))).toMatchObject({ code: '23514' });
    await season('2027-01-01', '2027-04-02', 1840);
    expect(await errorOf(season('2027-02-01', '2027-02-28'))).toMatchObject({ code: '23P01', constraint: 'seasons_apart' });
    expect(await errorOf(season('2026-12-15', '2027-01-01'))).toMatchObject({ code: '23P01', constraint: 'seasons_apart' });
    await season('2026-12-15', '2026-12-31');
    await season('2027-04-03', '2027-04-30');
    const days = await db.query(
      'SELECT to_char(starts_on, \'YYYY-MM-DD\') AS starts_on FROM seasons WHERE group_id = $1 ORDER BY starts_on',
      [g],
    );
    expect(days.rows.map((row) => (row as { starts_on: string }).starts_on)).toEqual(['2026-12-15', '2027-01-01', '2027-04-03']);
  });
});

describe('invites', () => {
  it('refuses a code of the wrong shape, and a second open invite for a group', async () => {
    const g = await group();
    const invite = (code: string) =>
      db.query('INSERT INTO invites (code, group_id, created_at, expires_at) VALUES ($1, $2, $3, $4)', [
        code,
        g,
        AT,
        new Date(AT.getTime() + 1000),
      ]);
    expect(await errorOf(invite('k7m2qx'))).toMatchObject({ code: '23514' });
    expect(await errorOf(invite('K7M2Q0'))).toMatchObject({ code: '23514' });
    await invite('K7M2QX');
    expect(await errorOf(invite('K7M2QY'))).toMatchObject({ code: '23505', constraint: 'invites_one_open' });
  });
});

describe('consents', () => {
  it('refuses a version of the wrong shape, and Automatos taking it before it was agreed', async () => {
    const sam = await person();
    const consent = (version: string, recorded: Date | null) =>
      db.query('INSERT INTO consents (person_id, version, agreed_at, automatos_recorded_at) VALUES ($1, $2, $3, $4)', [
        sam,
        version,
        AT,
        recorded,
      ]);
    expect(await errorOf(consent('January', null))).toMatchObject({ code: '23514' });
    expect(await errorOf(consent('2027-01', new Date(AT.getTime() - 1)))).toMatchObject({ code: '23514' });
    await consent('2027-01', AT);
  });
});
