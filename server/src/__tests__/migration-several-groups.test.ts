// The migration of more than one group (migrations/1797465600000_fourteen-several-groups.sql),
// written straight in SQL with no server code in front: a share kept on the item carried over into
// book_shares, a person in a second group, a book line in each group an item is in; and its Down
// migration, which puts back one current group a person (the one joined first) and one share and
// one book line an item.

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

const FILE = '1797465600000_fourteen-several-groups.sql';
const AT = new Date('2027-01-12T10:00:00.000Z');
const LATER = new Date('2027-01-12T11:00:00.000Z');

const sqlOf = (): string => readFileSync(path.join(MIGRATIONS_DIR, FILE), 'utf8');
const downSqlOf = (content: string): string => content.slice(content.search(/^--\s*Down Migration/im));

async function person(): Promise<string> {
  const id = newPersonId();
  await db.query('INSERT INTO people (id, clerk_user_id) VALUES ($1, $2)', [id, `user_${randomUUID()}`]);
  return id;
}

async function group(): Promise<string> {
  const id = randomUUID();
  await db.query('INSERT INTO groups (id, name, time_zone, created_at) VALUES ($1, $2, $3, $4)', [id, 'Sunday League', 'Europe/Lisbon', AT]);
  return id;
}

async function member(groupId: string, personId: string, joinedAt: Date): Promise<string> {
  const id = randomUUID();
  await db.query("INSERT INTO members (id, group_id, person_id, role, joined_at) VALUES ($1, $2, $3, 'member', $4)", [id, groupId, personId, joinedAt]);
  return id;
}

async function item(personId: string): Promise<string> {
  const id = randomUUID();
  await db.query("INSERT INTO book_items (id, person_id, kind, content, created_at) VALUES ($1, $2, 'workout', '{}', $3)", [id, personId, AT]);
  return id;
}

const bookLine = (groupId: string, memberId: string, itemId: string) =>
  db.query("INSERT INTO chat_events (id, group_id, member_id, type, data, created_at) VALUES ($1, $2, $3, 'book', $4, $5)", [
    randomUUID(),
    groupId,
    memberId,
    { itemId },
    AT,
  ]);

const rows = async (sql: string): Promise<readonly unknown[]> => (await db.query(sql)).rows;

describe('the migration of more than one group', () => {
  it('carries a share over into book_shares, lets a person into a second group, and puts back one of each going down', async () => {
    const content = sqlOf();
    await db.pglite.exec(downSqlOf(content));
    const ana = await person();
    const [lisbon, madrid] = [await group(), await group()];
    const inLisbon = await member(lisbon, ana, AT);
    const shared = await item(ana);
    await db.query('UPDATE book_items SET shared_member_id = $2, shared_at = $3 WHERE id = $1', [shared, inLisbon, AT]);
    await bookLine(lisbon, inLisbon, shared);
    await expect(member(madrid, ana, LATER)).rejects.toMatchObject({ code: '23505' });

    await db.pglite.exec(upSqlOf(content));
    expect(await rows('SELECT item_id, member_id, shared_at FROM book_shares')).toEqual([{ item_id: shared, member_id: inLisbon, shared_at: AT }]);
    // the old columns stay for the server still running while this one starts: its reads still answer
    expect(await rows('SELECT shared_member_id, shared_at FROM book_items')).toEqual([{ shared_member_id: inLisbon, shared_at: AT }]);
    const inMadrid = await member(madrid, ana, LATER);
    await db.query('INSERT INTO book_shares (item_id, member_id, shared_at) VALUES ($1, $2, $3)', [shared, inMadrid, LATER]);
    await bookLine(madrid, inMadrid, shared);
    await expect(bookLine(madrid, inMadrid, shared)).rejects.toMatchObject({ code: '23505' });
    await expect(member(madrid, ana, LATER)).rejects.toMatchObject({ code: '23505', constraint: 'members_one_current_membership' });

    await db.pglite.exec(downSqlOf(content));
    expect(await rows('SELECT id FROM members WHERE left_at IS NULL')).toEqual([{ id: inLisbon }]);
    expect(await rows('SELECT shared_member_id, shared_at FROM book_items')).toEqual([{ shared_member_id: inMadrid, shared_at: LATER }]);
    expect(await rows("SELECT group_id FROM chat_events WHERE type = 'book'")).toEqual([{ group_id: madrid }]);
    await db.pglite.exec(upSqlOf(content));
    expect(await rows('SELECT member_id FROM book_shares')).toEqual([{ member_id: inMadrid }]);
  });
});
