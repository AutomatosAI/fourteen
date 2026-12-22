// PRD-009's two migrations (1798156800000_fourteen-together.sql, 1798156800001_fourteen-group-dinners.sql),
// written straight in SQL with no server code in front: what the tables refuse, the new kinds of line,
// push and report, and that each Down undoes its Up, keeping every row that was there before it.

import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { MIGRATIONS_DIR } from '../migrate.js';
import { groupOf, memberIdOf } from './support/actions.js';
import { harness } from './support/harness.js';
import { testDb, upSqlOf, type TestDb } from './support/pglite-db.js';
import { seasonGroup, setClock } from './support/season.js';
import { dinnersWritten, roomLineWritten, roomWritten } from './support/shared.js';

const FILES = ['1798156800000_fourteen-together.sql', '1798156800001_fourteen-group-dinners.sql'] as const;
const CHECK = { code: '23514' };
const TWICE = { code: '23505' };

let db: TestDb;
let ids: Readonly<{ groupId: string; memberId: string; personId: string }>;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(async () => {
  await db.reset();
  const h = await harness(db);
  setClock(h, '2027-01-11T10:00:00Z');
  const { sam } = await seasonGroup(h);
  ids = { groupId: (await groupOf(h, sam)).id, memberId: await memberIdOf(h, sam), personId: sam.id };
});

const sqlOf = (file: string): string => readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
const up = (file: string) => db.pglite.exec(upSqlOf(sqlOf(file)));
const down = (file: string) => db.pglite.exec(sqlOf(file).slice(sqlOf(file).search(/^--\s*Down Migration/im)));

const reported = (target: string) =>
  db.query(`INSERT INTO reports (id, reporter_id, target, target_id, reason, reported_at) VALUES ($1, $2, $3, $4, 'other', now())`, [
    randomUUID(), ids.personId, target, randomUUID(),
  ]);
const count = async (table: string, where = 'true'): Promise<number> => (await db.query(`SELECT 1 FROM ${table} WHERE ${where}`)).rows.length;

describe('the two migrations', () => {
  it('are the last there are, in this order', () => {
    const all = readdirSync(MIGRATIONS_DIR).filter((name) => name.endsWith('.sql')).sort();
    expect(all.slice(-2)).toEqual([...FILES]);
  });

  it('go down, taking only what they added, and up again', async () => {
    await roomWritten(db, ids.groupId, ids.memberId, [ids.memberId]);
    await roomLineWritten(db, ids.groupId, [ids.memberId, randomUUID()]);
    await dinnersWritten(db, ids.groupId, ids.memberId, '2027-01-11', [{ item: 'eggs' }]);
    for (const target of ['library', 'together', 'dinners']) await reported(target);
    const before = await count('chat_events', "type NOT IN ('together', 'dinners_shared')");
    await down(FILES[1]);
    expect([await count('reports'), await count('chat_events')]).toEqual([2, before + 1]);
    await expect(reported('dinners')).rejects.toMatchObject(CHECK);
    await down(FILES[0]);
    expect([await count('reports'), await count('chat_events')]).toEqual([1, before]);
    await expect(reported('together')).rejects.toMatchObject(CHECK);
    await expect(roomLineWritten(db, ids.groupId, [])).rejects.toMatchObject(CHECK);
    for (const file of FILES) await up(file);
    await reported('dinners');
    expect(await count('together_rooms')).toBe(0);
  });
});

describe('a room', () => {
  const set = (what: string) => db.query(`UPDATE together_rooms SET ${what}`);
  const person = (what: string) => db.query(`UPDATE together_people SET ${what}`);

  it('has a start once it is going and an end once it is over, and holds each person once', async () => {
    const roomId = await roomWritten(db, ids.groupId, ids.memberId, [ids.memberId]);
    await expect(set('starts_at = NULL')).rejects.toMatchObject(CHECK);
    await expect(set("state = 'waiting'")).rejects.toMatchObject(CHECK);
    await expect(set("state = 'over'")).rejects.toMatchObject(CHECK);
    await expect(set("state = 'closed'")).rejects.toMatchObject(CHECK);
    await expect(set("check_in = 'chess'")).rejects.toMatchObject(CHECK);
    await set("state = 'over', starts_at = NULL, ended_at = now()"); // nobody started it
    await expect(db.query('INSERT INTO together_people (room_id, member_id, joined_at) VALUES ($1, $2, now())', [roomId, ids.memberId])).rejects.toMatchObject(TWICE);
  });

  it('keeps a person’s state, their step and the times that go with it', async () => {
    await roomWritten(db, ids.groupId, ids.memberId, [ids.memberId]);
    for (const wrong of ["state = 'paused'", "state = 'done'", 'step = 361', 'step = -1', "state = 'resting'", 'paused_ms = -1']) {
      await expect(person(wrong), wrong).rejects.toMatchObject(CHECK);
    }
    await person("state = 'paused', paused_at = now(), step = 6");
    await person("state = 'done', paused_at = NULL, finished_at = now(), step = 12");
  });
});

describe('a group’s dinners', () => {
  const item = (what: string) => db.query(`UPDATE group_dinner_items SET ${what}`);

  it('are one a group a week, by its Monday, with one line', async () => {
    await dinnersWritten(db, ids.groupId, ids.memberId, '2027-01-11', []);
    await expect(dinnersWritten(db, ids.groupId, ids.memberId, '2027-01-11', [])).rejects.toMatchObject(TWICE);
    await expect(dinnersWritten(db, ids.groupId, ids.memberId, '2027-01-12', [])).rejects.toMatchObject(CHECK);
    await db.query('DELETE FROM group_dinners');
    await expect(dinnersWritten(db, ids.groupId, ids.memberId, '2027-01-11', [])).rejects.toMatchObject(TWICE); // the line
    await db.query("UPDATE chat_events SET removed_at = now() WHERE type = 'dinners_shared'");
    await db.query('DELETE FROM group_dinners');
    await dinnersWritten(db, ids.groupId, ids.memberId, '2027-01-11', []);
  });

  it('hold a list whose ticks have a time, and a name only while ticked', async () => {
    await dinnersWritten(db, ids.groupId, ids.memberId, '2027-01-11', [{ item: 'eggs', tickedBy: ids.memberId }]);
    for (const wrong of ['tick_at = NULL', 'ticked = false', "aisle = 'drinks'", "item = ''", `item = '${'x'.repeat(61)}'`, "amount = ''"]) {
      await expect(item(wrong), wrong).rejects.toMatchObject(CHECK);
    }
    await item('ticked = false, ticked_by = NULL');
  });
});
