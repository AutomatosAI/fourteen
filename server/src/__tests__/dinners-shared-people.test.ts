// Who sees and who keeps what of a group's dinners: a block either way on every route, and leaving,
// being removed and deleting everything, for the one who shared, one who added and one who ticked.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { block, deleteAll, leave, removeMember, report, timeline } from './support/actions.js';
import { errorOf } from './support/harness.js';
import {
  add, added, kept, lineCalled, read, share, takeBack, takeOff, tick, trio, viewed, WEEK,
  type Trio,
} from './support/group-dinners.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

/** Bob shared; Ann added a thing and ticked a line. Sam owns the group. */
async function world(): Promise<Trio & Readonly<{ soap: string; onions: string }>> {
  const t = await trio(db);
  await kept(t.h, t.bob);
  expect((await share(t.h, t.bob)).statusCode).toBe(200);
  const soap = await added(t.h, t.ann, 'Soap');
  const onions = (await lineCalled(t.h, t.ann, 'red onions')).id;
  expect((await tick(t.h, t.ann, onions)).statusCode).toBe(200);
  return { ...t, soap, onions };
}

const tonight = async (w: Trio, who: 'sam' | 'ann') =>
  (await w.h.request({ method: 'GET', url: '/v1/today', headers: w[who].headers })).json<{ dinnerTonight: unknown }>().dinnerTonight;
const sharedLines = async (w: Trio) => (await timeline(w.h, w.sam)).items.filter((one) => one.type === 'dinners_shared');

describe.each(['the reader blocks the sharer', 'the sharer blocks the reader'] as const)('a block: %s', (direction) => {
  async function apart() {
    const w = await world();
    const [who, whom] = direction === 'the reader blocks the sharer' ? [w.ann, w.bobId] : [w.bob, w.annId];
    expect((await block(w.h, who, whom)).statusCode).toBe(204);
    return w;
  }

  it('reads the week as not there on every route but sharing, which still says already_shared', async () => {
    const w = await apart();
    const answers = [
      await read(w.h, w.ann),
      await takeBack(w.h, w.ann),
      await add(w.h, w.ann, 'Tea'),
      await tick(w.h, w.ann, w.onions, false),
      await takeOff(w.h, w.ann, w.soap),
    ];
    expect(answers.map((answer) => [answer.statusCode, errorOf(answer).code])).toEqual(Array(5).fill([404, 'not_found']));
    await kept(w.h, w.ann);
    expect(errorOf(await share(w.h, w.ann)).code).toBe('already_shared');
    expect(errorOf(await share(w.h, w.ann, true)).code).toBe('not_yours');
    expect(await tonight(w, 'ann')).toBeNull();
    const { id } = await viewed(w.h, w.sam);
    expect(errorOf(await report(w.h, w.ann, { target: { type: 'dinners', id }, reason: 'offensive' })).code).toBe('item_not_found');
    expect((await viewed(w.h, w.sam)).list.map((line) => line.item)).toContain('Soap'); // the others' list is whole
  });
});

describe.each(['the reader blocks the other', 'the other blocks the reader'] as const)('a block between two members: %s', (direction) => {
  it('hides what they added and their name on a tick, and nothing from the rest', async () => {
    const w = await world();
    const [who, whom] = direction === 'the reader blocks the other' ? [w.sam, w.annId] : [w.ann, w.samId];
    expect((await block(w.h, who, whom)).statusCode).toBe(204);
    const view = await viewed(w.h, w.sam);
    expect(view.list.map((line) => line.item)).toEqual(['red onions', 'chickpeas']);
    expect(view.list[0]?.ticked).toMatchObject({ member: null });
    expect(errorOf(await tick(w.h, w.sam, w.soap)).code).toBe('item_not_found');
    expect((await takeOff(w.h, w.sam, w.soap)).statusCode).toBe(204); // not there for this reader
    expect((await viewed(w.h, w.bob)).list.map((line) => line.item)).toEqual(['red onions', 'chickpeas', 'Soap']);
    const answer = await tick(w.h, w.sam, w.onions);
    expect(answer.json()).toMatchObject({ item: { ticked: { member: null } } });
    const { id } = view;
    expect((await report(w.h, w.sam, { target: { type: 'dinners', id }, reason: 'offensive' })).statusCode).toBe(201);
    const words = (await db.query('SELECT words FROM reports')).rows as { words: string }[];
    expect(words[0]?.words).not.toContain('Soap');
  });
});

type Way = 'leaves' | 'is removed' | 'deletes everything';

async function gone(w: Trio, who: 'bob' | 'ann', way: Way): Promise<void> {
  const answer =
    way === 'leaves'
      ? await leave(w.h, w[who])
      : way === 'is removed'
        ? await removeMember(w.h, w.sam, who === 'bob' ? w.bobId : w.annId)
        : await deleteAll(w.h, w[who]);
  expect(answer.statusCode).toBe(204);
  await w.h.idle();
}

describe.each(['leaves', 'is removed', 'deletes everything'] as const)('a person who %s', (way) => {
  it('takes the dinners they shared, their list and the line', async () => {
    const w = await world();
    await gone(w, 'bob', way);
    expect(errorOf(await read(w.h, w.sam)).code).toBe('not_found');
    expect((await db.query('SELECT 1 FROM group_dinner_items')).rows).toEqual([]);
    expect(await sharedLines(w)).toEqual([]);
  });

  it('takes what they added and leaves what they ticked ticked, with no name', async () => {
    const w = await world();
    await gone(w, 'ann', way);
    const view = await viewed(w.h, w.sam);
    expect(view.list.map((line) => line.item)).toEqual(['red onions', 'chickpeas']);
    expect(view.list[0]?.ticked).toMatchObject({ member: null });
    const again = await tick(w.h, w.sam, w.onions);
    expect(again.json()).toMatchObject({ item: { ticked: { member: null } } }); // still ticked, still no name
    expect(await sharedLines(w)).toHaveLength(1);
  });

  it('takes the line with dinners they put in the place of another’s', async () => {
    const w = await world();
    await kept(w.h, w.sam);
    expect((await share(w.h, w.sam, true)).statusCode).toBe(200);
    await kept(w.h, w.ann);
    expect((await takeBack(w.h, w.sam)).statusCode).toBe(204);
    expect((await share(w.h, w.ann)).statusCode).toBe(200);
    await db.query('UPDATE group_dinners SET member_id = $1', [w.bobId]); // as the owner's replace leaves it
    await gone(w, 'bob', way);
    expect((await read(w.h, w.sam, WEEK)).statusCode).toBe(404);
    expect(await sharedLines(w)).toEqual([]);
  });
});
