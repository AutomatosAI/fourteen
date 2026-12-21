// The migration of the recipes and workouts library (migrations/1797984000000_fourteen-book-library.sql),
// written straight in SQL with no server code in front: what its table refuses, a report's new kind,
// and that its Down migration undoes it and its Up runs again with the same rows.

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { MIGRATIONS_DIR } from '../migrate.js';
import { newPersonId } from '../people/ids.js';
import { testDb, upSqlOf, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const FILE = '1797984000000_fourteen-book-library.sql';
const AT = new Date('2027-01-04T10:00:00.000Z');

const sqlOf = (): string => readFileSync(path.join(MIGRATIONS_DIR, FILE), 'utf8');
const downSqlOf = (content: string): string => content.slice(content.search(/^--\s*Down Migration/im));

type Item = Readonly<Record<'id' | 'kind' | 'by' | 'course' | 'kit' | 'focus' | 'checkIn', string | null> & { content: object }>;
const RECIPE: Item = { id: 'chef-soup', kind: 'recipe', by: 'chef', course: 'lunch', kit: null, focus: null, checkIn: null, content: { kind: 'recipe' } };
const WORKOUT: Item = { id: 'trainer-legs', kind: 'workout', by: 'trainer', course: null, kit: 'none', focus: 'legs', checkIn: 'strength', content: { kind: 'workout' } };
const add = (item: Item) =>
  db.query('INSERT INTO book_library (id, kind, written_by, course, kit, focus, check_in, content) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)', [
    item.id, item.kind, item.by, item.course, item.kit, item.focus, item.checkIn, JSON.stringify(item.content),
  ]);
afterEach(() => db.query('DELETE FROM book_library WHERE id = ANY($1)', [[RECIPE.id, WORKOUT.id]]));
/** A second item with `part` of it changed, its id starting with who wrote it. */
const another = (item: Item, part: Partial<Item>): Item => ({ ...item, ...part, id: `${part.by ?? item.by}-another` });
const everyItem = async () => (await db.query('SELECT * FROM book_library ORDER BY id')).rows;

const addReport = async (target: string): Promise<void> => {
  const personId = newPersonId();
  await db.query('INSERT INTO people (id, clerk_user_id, created_at) VALUES ($1, $2, $3)', [personId, `user_${randomUUID()}`, AT]);
  await db.query(`INSERT INTO reports (id, reporter_id, target, target_id, reason, reported_at) VALUES ($1, $2, $3, 'chef-soup', 'other', $4)`, [
    randomUUID(), personId, target, AT,
  ]);
};
const reportsOf = async (target: string): Promise<number> => (await db.query('SELECT 1 FROM reports WHERE target = $1', [target])).rows.length;

describe(FILE, () => {
  it('refuses an id a book’s item could have, one that does not start with who wrote it or a path would not carry, and an id twice', async () => {
    const uuids = [randomUUID(), 'deadbeef-cafe-4abc-9def-abcdefabcdef'];
    const others = ['trainer-soup', 'soup', 'chef', 'chef-', '-soup', 'chef--soup', 'Chef-soup', 'chef_soup', 'chef-soup/1', 'chef soup', 'chef-soup\n'];
    const ids = [...uuids, ...others, `chef-${'a'.repeat(60)}`];
    for (const id of ids) await expect(add({ ...RECIPE, id })).rejects.toThrow(/book_library_id_shape/);
    await add(RECIPE);
    await add(WORKOUT);
    await expect(add(RECIPE)).rejects.toThrow(/book_library_pkey/);
  });

  it('refuses a word it does not know in each place that takes one, and content past its size', async () => {
    const wrong: [Item, RegExp][] = [
      [another(RECIPE, { kind: 'plan', content: { kind: 'plan' } }), /book_library_(kind_known|of_its_kind)/],
      [another(RECIPE, { by: 'physio' }), /_written_by_known/],
      [another(RECIPE, { course: 'supper' }), /_course_known/],
      [another(WORKOUT, { kit: 'kettlebell' }), /_kit_known/],
      [another(WORKOUT, { focus: 'arms' }), /_focus_known/],
      [another(WORKOUT, { checkIn: 'legs' }), /_check_in_known/],
      [another(RECIPE, { content: { kind: 'recipe', title: 'a'.repeat(16_384) } }), /_content_size/],
    ];
    for (const [item, constraint] of wrong) await expect(add(item)).rejects.toThrow(constraint);
  });

  it('holds a recipe to its course and a workout to its kit, focus and check-in, and content to its kind', async () => {
    const wrong = [
      another(RECIPE, { course: null }),
      another(RECIPE, { kit: 'none' }),
      another(RECIPE, { focus: 'legs' }),
      another(RECIPE, { checkIn: 'other' }),
      another(RECIPE, { content: { kind: 'workout' } }),
      another(RECIPE, { content: {} }),
      another(WORKOUT, { course: 'lunch' }),
      another(WORKOUT, { kit: null }),
      another(WORKOUT, { focus: null }),
      another(WORKOUT, { checkIn: null }),
    ];
    for (const item of wrong) await expect(add(item)).rejects.toThrow(/book_library_of_its_kind/);
  });

  it('takes a report of an item, undoes itself, and runs again with the same rows', async () => {
    const before = await everyItem();
    expect(before.length).toBeGreaterThan(0);
    await addReport('library');
    await addReport('private_reply');
    await expect(addReport('recipe')).rejects.toThrow(/reports_target_known/);

    const sql = sqlOf();
    await db.pglite.exec(downSqlOf(sql));
    expect((await db.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'book_library'")).rows).toEqual([]);
    expect([await reportsOf('library'), await reportsOf('private_reply')]).toEqual([0, 1]);
    await expect(addReport('library')).rejects.toThrow(/reports_target_known/);

    await db.pglite.exec(upSqlOf(sql));
    expect(await everyItem()).toEqual(before);
    await addReport('library');
    expect(await reportsOf('library')).toBe(1);
  });
});
