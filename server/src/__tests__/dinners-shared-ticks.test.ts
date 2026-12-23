// Ticks on a group's list (docs/api.md, "A group's dinners"): the latest `at` wins, a phone ahead of
// the server counts as now, two at once leave it ticked once under the first name.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ListItem } from '../dinners/shared-schemas.js';
import { add, lineCalled, NOW, sharedTrio, tick, type Trio } from './support/group-dinners.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const AT_09 = '2027-01-12T09:00:00.000Z';
const AT_08 = '2027-01-12T08:00:00.000Z';
const AT_07 = '2027-01-12T07:00:00.000Z';

async function world(): Promise<Trio & Readonly<{ id: string }>> {
  const t = await sharedTrio(db);
  return { ...t, id: (await lineCalled(t.h, t.sam, 'red onions')).id };
}

const item = (answer: Awaited<ReturnType<typeof tick>>): ListItem => {
  expect(answer.statusCode).toBe(200);
  return answer.json<{ item: ListItem }>().item;
};

describe('a tick', () => {
  it('is taken with who and when, and taken off again', async () => {
    const w = await world();
    expect(item(await tick(w.h, w.bob, w.id, true, AT_08)).ticked).toEqual({
      member: { memberId: w.bobId, displayName: 'Bob', you: true },
      at: AT_08,
    });
    expect(item(await tick(w.h, w.ann, w.id, false, AT_09)).ticked).toBeNull();
  });

  it('says when a line last changed, unticked too, so a slow phone can tick it after that', async () => {
    const w = await world();
    const moments = async () => (await lineCalled(w.h, w.sam, 'red onions')).changedAt;
    expect(await moments()).toBeNull();
    expect(item(await tick(w.h, w.bob, w.id, true, AT_08)).changedAt).toBe(AT_08);
    expect(item(await tick(w.h, w.ann, w.id, false, AT_09))).toMatchObject({ ticked: null, changedAt: AT_09 });
    expect(await moments()).toBe(AT_09);
    expect(item(await tick(w.h, w.bob, w.id, true, AT_08))).toMatchObject({ ticked: null, changedAt: AT_09 }); // too early
    const after = new Date(Date.parse(AT_09) + 1).toISOString();
    expect(item(await tick(w.h, w.bob, w.id, true, after))).toMatchObject({ ticked: { at: after }, changedAt: after });
  });

  it('is one tick, under one name, when two people tick at the same moment', async () => {
    const w = await world();
    const both = await Promise.all([tick(w.h, w.bob, w.id, true, AT_08), tick(w.h, w.ann, w.id, true, AT_08)]);
    const [one, other] = both.map((answer) => item(answer).ticked?.member?.memberId);
    expect(one).toBe(other);
    expect([w.bobId, w.annId]).toContain(one);
    expect((await lineCalled(w.h, w.sam, 'red onions')).ticked).toMatchObject({ member: { memberId: one }, at: AT_08 });
  });

  it('of a line ticked already keeps the first name, with the later time', async () => {
    const w = await world();
    await tick(w.h, w.bob, w.id, true, AT_08);
    expect(item(await tick(w.h, w.ann, w.id, true, AT_09)).ticked).toEqual({
      member: { memberId: w.bobId, displayName: 'Bob', you: false },
      at: AT_09,
    });
  });

  it('made hours ago with no signal changes nothing when it arrives after a newer one', async () => {
    const w = await world();
    await tick(w.h, w.bob, w.id, true, AT_09);
    expect(item(await tick(w.h, w.ann, w.id, false, AT_07)).ticked?.at).toBe(AT_09);
    await tick(w.h, w.ann, w.id, false, NOW);
    expect(item(await tick(w.h, w.bob, w.id, true, AT_08)).ticked).toBeNull();
  });

  it('counts a later tick of a ticked line, so an untick made before it does not undo it', async () => {
    const w = await world();
    await tick(w.h, w.bob, w.id, true, AT_07);
    await tick(w.h, w.ann, w.id, true, AT_09);
    expect(item(await tick(w.h, w.sam, w.id, false, AT_08)).ticked?.member).toMatchObject({ memberId: w.bobId });
  });

  it('is not behind the limit on writes: a phone back from a shop sends a list at once', async () => {
    const t = await sharedTrio(db, 10);
    const { id } = await lineCalled(t.h, t.sam, 'red onions');
    let status = 201;
    while (status === 201) status = (await add(t.h, t.bob, 'Soap')).statusCode;
    expect(status).toBe(429); // Bob's writes are used up
    expect((await tick(t.h, t.bob, id)).statusCode).toBe(200);
  });

  it('from a clock set before time began is taken as the earliest there is', async () => {
    const w = await world();
    expect(item(await tick(w.h, w.bob, w.id, true, '0000-01-01T00:00:00Z')).ticked?.at).toBe('1970-01-01T00:00:00.000Z');
  });

  it('from a phone whose clock is ahead counts as now', async () => {
    const w = await world();
    expect(item(await tick(w.h, w.bob, w.id, true, '2027-01-13T10:00:00+00:00')).ticked?.at).toBe(NOW);
    w.h.clock.now = new Date('2027-01-12T10:00:01.000Z');
    expect(item(await tick(w.h, w.ann, w.id, false, '2027-01-12T10:00:01.000Z')).ticked).toBeNull();
  });
});
