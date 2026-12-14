// The migration of the review's fixes (migrations/1797206400005_fourteen-wave-one-fixes.sql),
// written straight in SQL with no server code in front: the two indexes on the member, applied
// again with no error (IF NOT EXISTS); the 'consent' lease and nothing else new; the pint press's
// `answered`; request_marks; and rooms_owed's own guards. Its Down migration undoes it.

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

const FILE = '1797206400005_fourteen-wave-one-fixes.sql';
const AT = new Date('2027-01-12T10:00:00.000Z');
const ROOM = 'room-0001';

const sqlOf = (): string => readFileSync(path.join(MIGRATIONS_DIR, FILE), 'utf8');
const downSqlOf = (content: string): string => content.slice(content.search(/^--\s*Down Migration/im));

async function indexesOn(table: string): Promise<string[]> {
  const result = await db.query('SELECT indexdef FROM pg_indexes WHERE schemaname = $1 AND tablename = $2', ['public', table]);
  return result.rows.map((row) => (row as { indexdef: string }).indexdef);
}

const owe = (kind: string, groupId: string | null, roomId = ROOM) =>
  db.query('INSERT INTO rooms_owed (room_id, kind, group_id, owed_since, next_try_at) VALUES ($1, $2, $3, $4, $4)', [
    roomId,
    kind,
    groupId,
    AT,
  ]);

describe('the migration of the review fixes', () => {
  it('indexes chat_events and room_posts by member, and applies again with no error', async () => {
    expect(await indexesOn('chat_events')).toContain('CREATE INDEX chat_events_by_member ON public.chat_events USING btree (member_id)');
    expect(await indexesOn('room_posts')).toContain('CREATE INDEX room_posts_by_member ON public.room_posts USING btree (member_id)');
    const indexLines = upSqlOf(sqlOf())
      .split('\n')
      .filter((line) => line.startsWith('CREATE INDEX IF NOT EXISTS'));
    expect(indexLines).toHaveLength(2);
    for (const line of indexLines) await db.pglite.exec(line);
  });

  it("takes a 'consent' lease, and still refuses an unknown kind", async () => {
    const personId = newPersonId();
    await db.query('INSERT INTO people (id, clerk_user_id) VALUES ($1, $2)', [personId, 'user_lease1']);
    const lease = (kind: string) =>
      db.query('INSERT INTO turn_leases (person_id, kind, token, expires_at) VALUES ($1, $2, gen_random_uuid(), $3)', [personId, kind, AT]);
    await lease('consent');
    await expect(lease('other')).rejects.toThrow();
    const columns = await db.query("SELECT column_default FROM information_schema.columns WHERE table_name = 'pint_presses' AND column_name = 'answered'");
    expect(columns.rows).toEqual([{ column_default: 'false' }]);
  });

  it('keeps request marks by token, many a person, and deletes them with the person', async () => {
    const personId = newPersonId();
    await db.query('INSERT INTO people (id, clerk_user_id) VALUES ($1, $2)', [personId, 'user_marks1']);
    const mark = () =>
      db.query('INSERT INTO request_marks (token, person_id, expires_at) VALUES (gen_random_uuid(), $1, $2)', [personId, AT]);
    await mark();
    await mark();
    await expect(
      db.query('INSERT INTO request_marks (token, person_id, expires_at) VALUES (gen_random_uuid(), $1, $2)', ['fourteen:none', AT]),
    ).rejects.toThrow();
    await db.query('DELETE FROM people WHERE id = $1', [personId]);
    expect((await db.query('SELECT 1 FROM request_marks')).rows).toEqual([]);
  });

  it('keeps an owed delete with no group and an owed sync only with one, of a known kind and a room id of the right shape', async () => {
    await owe('delete', null);
    await expect(owe('delete', null)).rejects.toThrow();
    await expect(owe('sync', null, 'room-0002')).rejects.toThrow();
    await expect(owe('delete', '00000000-0000-4000-8000-000000000000', 'room-0003')).rejects.toThrow();
    await expect(owe('archive', null, 'room-0004')).rejects.toThrow();
    await expect(owe('delete', null, 'room/../x')).rejects.toThrow();
  });

  it('is undone by its Down migration, and applies again after it', async () => {
    const content = sqlOf();
    await db.pglite.exec(downSqlOf(content));
    expect(await indexesOn('chat_events')).not.toContain('CREATE INDEX chat_events_by_member ON public.chat_events USING btree (member_id)');
    expect((await db.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'rooms_owed'")).rows).toEqual([]);
    expect((await db.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'request_marks'")).rows).toEqual([]);
    await db.pglite.exec(upSqlOf(content));
    expect((await db.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'rooms_owed'")).rows).toHaveLength(1);
  });
});
