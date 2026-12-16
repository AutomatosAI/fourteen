// More than one group (PRD-003 US-301; docs/api.md, "More than one group"), for the person: leaving
// one of two, delete all with several (one owned), the last step refusing while a membership is
// current, a name across groups (and a rename racing a join), the book in two groups, a block that
// holds everywhere, the pint's follow-up, a picture read through its own group, and a scan that
// nothing of one group reaches a member of another.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { WORKOUT } from '../book/__tests__/support/fixtures.js';
import { MembershipsRemain } from '../people/erase-store.js';
import { PUSH_WORDS } from '../push/words.js';
import { postPhotoLine, readPhoto, uploaded } from '../photos/__tests__/support/photo-calls.js';
import { deleteAll, groupOf, pushedTo, putToken, tokenFor } from './support/actions.js';
import { errorOf, harness } from './support/harness.js';
import { consented, GROUP_BODY, inviteCodeIn, joined, startGroup } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { setClock, setTargets } from './support/season.js';
import { call, inGroup, memberIn, twoGroups } from './support/several.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const TUNING = { tuning: { writeBurst: 200, personBurst: 200 } };
const SESSION = Object.freeze({ startedAt: '2027-01-12T07:00:00Z', minutes: 30, type: 'run', source: 'manual' });

async function rows(sql: string, params: readonly unknown[] = []): Promise<readonly unknown[]> {
  return (await db.query(sql, [...params])).rows;
}

const count = async (sql: string, params: readonly unknown[] = []): Promise<number> =>
  ((await rows(sql, params))[0] as { n: number }).n;

describe('leaving one of two groups', () => {
  it('takes that group’s rows, lines and shares, and touches nothing in the other', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana, lisbon, madrid } = await twoGroups(h);
    await setTargets(h, ana, { sessionsAWeek: 3, dry: true });
    expect((await call(h, ana, 'POST', '/v1/check-ins', SESSION)).statusCode).toBe(201);
    expect((await call(h, ana, 'PUT', '/v1/dry-days/2027-01-12', { answer: 'dry' })).statusCode).toBe(200);
    const item = (await call(h, ana, 'POST', '/v1/book', { content: WORKOUT })).json<{ item: { id: string } }>().item;
    for (const group of [lisbon, madrid]) expect((await call(h, ana, 'PUT', inGroup(`/v1/book/${item.id}/share`, group))).statusCode).toBe(204);
    const mine = async () => (await call(h, ana, 'GET', '/v1/book')).json<{ mine: { sharedIn: string[] }[] }>().mine[0]?.sharedIn;
    expect([...((await mine()) ?? [])].sort()).toEqual([lisbon.id, madrid.id].sort());
    const inLisbon = await memberIn(h, ana, lisbon);
    const inMadrid = await memberIn(h, ana, madrid);
    expect(errorOf(await call(h, ana, 'POST', '/v1/groups/current/leave')).code).toBe('group_needed');
    expect((await call(h, ana, 'POST', inGroup('/v1/groups/current/leave', lisbon))).statusCode).toBe(204);
    for (const table of ['member_targets', 'dry_days', 'check_ins', 'book_shares']) {
      expect([table, await count(`SELECT count(*)::int AS n FROM ${table} WHERE member_id = $1`, [inLisbon])]).toEqual([table, 0]);
      expect([table, await count(`SELECT count(*)::int AS n FROM ${table} WHERE member_id = $1`, [inMadrid])]).toEqual([table, 1]);
    }
    const books = "SELECT group_id FROM chat_events WHERE type = 'book' AND removed_at IS NULL";
    expect(await rows(books)).toEqual([{ group_id: madrid.id }]);
    expect(await mine()).toEqual([madrid.id]);
    const me = (await call(h, ana, 'GET', '/v1/me')).json<{ groups: { id: string }[]; group: { id: string } }>();
    expect([me.groups.map((group) => group.id), me.group.id]).toEqual([[madrid.id], madrid.id]);
    expect((await call(h, ana, 'POST', '/v1/check-ins', { ...SESSION, source: 'health' })).statusCode).toBe(200);
  });
});

describe('delete all with several groups', () => {
  it('ends every membership as leaving does: a new owner where others stay, the group gone where none do', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana, sam, lisbon } = await twoGroups(h);
    const crew = await startGroup(h, ana, { ...GROUP_BODY, name: 'Ana Crew' });
    const solo = await startGroup(h, ana, { ...GROUP_BODY, name: 'Ana Solo' });
    const bob = await consented(h, 'Bob');
    await joined(h, bob, inviteCodeIn(crew));
    expect((await deleteAll(h, ana)).statusCode).toBe(204);
    await h.idle();
    expect(await rows('SELECT id FROM people WHERE id = $1', [ana.id])).toEqual([]);
    expect(await rows('SELECT id FROM groups WHERE id = $1', [solo.id])).toEqual([]);
    expect((await groupOf(h, bob)).role).toBe('owner');
    expect((await groupOf(h, sam)).id).toBe(lisbon.id);
    expect(await count("SELECT count(*)::int AS n FROM members WHERE left_at IS NULL AND role = 'owner'")).toBe(3);
  });

  it('finishes on the next run when a group could not be left, and the last step refuses while a membership is current', async () => {
    const failing = { on: true, calls: 0 };
    const h = await harness(db, {
      ...TUNING,
      around: (deps) => ({
        ...deps,
        groups: {
          ...deps.groups,
          leave: async (leaving) => {
            failing.calls += 1;
            if (failing.on && failing.calls === 2) throw new Error('stopped between two groups');
            return deps.groups.leave(leaving);
          },
        },
      }),
    });
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana, madrid } = await twoGroups(h);
    await expect(h.deps.erasing.removePerson(ana.id as never, h.clock.now)).rejects.toThrow(MembershipsRemain);
    expect(await count('SELECT count(*)::int AS n FROM members WHERE person_id = $1 AND left_at IS NULL', [ana.id])).toBe(2);
    expect((await deleteAll(h, ana)).statusCode).toBeGreaterThanOrEqual(500);
    expect(await count('SELECT count(*)::int AS n FROM members WHERE person_id = $1 AND left_at IS NULL', [ana.id])).toBe(1);
    expect(await rows('SELECT id FROM people WHERE id = $1', [ana.id])).toHaveLength(1);
    failing.on = false;
    await h.jobs();
    await h.idle();
    expect(await rows('SELECT id FROM people WHERE id = $1', [ana.id])).toEqual([]);
    expect(await count('SELECT count(*)::int AS n FROM members WHERE group_id = $1 AND left_at IS NULL', [madrid.id])).toBe(1);
  });
});

describe('a name across groups', () => {
  it('refuses a name another member of any of the person’s groups holds', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana } = await twoGroups(h);
    for (const name of ['Cat', 'Sam']) {
      expect(errorOf(await call(h, ana, 'PUT', '/v1/me/name', { displayName: name })).code).toBe('name_taken');
    }
    expect((await call(h, ana, 'PUT', '/v1/me/name', { displayName: 'Anna' })).statusCode).toBe(200);
  });

  it('never leaves one name twice in a group when a rename and a join race', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const sam = await consented(h, 'Sam');
    const lisbon = await startGroup(h, sam, GROUP_BODY);
    const cat = await consented(h, 'Cat');
    const madrid = await startGroup(h, cat, { ...GROUP_BODY, name: 'Madrid Mornings' });
    const ana = await consented(h, 'Ana');
    await joined(h, ana, inviteCodeIn(lisbon));
    const both = await Promise.all([
      call(h, ana, 'PUT', '/v1/me/name', { displayName: 'Cat' }),
      call(h, ana, 'POST', `/v1/invites/${inviteCodeIn(madrid)}/join`),
    ]);
    expect(both.filter((answer) => answer.statusCode === 409).map((answer) => errorOf(answer).code)).toEqual(['name_taken']);
    const names = "SELECT lower(p.display_name) AS name, count(*)::int AS n FROM members m JOIN people p ON p.id = m.person_id WHERE m.group_id = $1 AND m.left_at IS NULL GROUP BY 1 HAVING count(*) > 1";
    expect(await rows(names, [madrid.id])).toEqual([]);
  });
});

describe('what is the person’s own', () => {
  it('holds a block made by a memberId of one group in every group', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana, sam, cat, lisbon, madrid } = await twoGroups(h);
    await joined(h, sam, (await call(h, cat, 'POST', '/v1/groups/current/invite')).json<{ code: string }>().code);
    const samInMadrid = await memberIn(h, sam, madrid);
    expect((await call(h, ana, 'PUT', `/v1/blocks/${samInMadrid}`)).statusCode).toBe(204);
    const blocked = (await call(h, ana, 'GET', '/v1/blocks')).json<{ blocks: { memberId: string }[] }>().blocks;
    expect(blocked).toHaveLength(1);
    expect((await call(h, sam, 'POST', inGroup('/v1/groups/current/chat/messages', lisbon), { text: 'MARK-SAM hello' })).statusCode).toBe(201);
    const page = await call(h, ana, 'GET', inGroup('/v1/groups/current/chat', lisbon));
    expect(page.payload).not.toContain('MARK-SAM');
    expect((await call(h, ana, 'PUT', `/v1/blocks/${await memberIn(h, ana, lisbon)}`)).statusCode).toBe(400);
  });

  it('carries the pint’s follow-up from a press in any group, and acknowledges it in all', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana, madrid } = await twoGroups(h);
    expect((await call(h, ana, 'POST', inGroup('/v1/pint', madrid), { tell: 'auto' })).statusCode).toBe(200);
    expect(await count('SELECT count(*)::int AS n FROM pint_presses p JOIN members m ON m.id = p.member_id WHERE m.group_id = $1', [madrid.id])).toBe(1);
    setClock(h, '2027-01-13T09:00:00Z');
    const followUp = async (url: string) => (await call(h, ana, 'GET', url)).json<{ pint: { followUp: unknown } }>().pint.followUp;
    expect(await followUp('/v1/today')).not.toBeNull();
    expect((await call(h, ana, 'DELETE', '/v1/pint/follow-up')).statusCode).toBe(204);
    expect(await followUp(inGroup('/v1/today', madrid))).toBeNull();
    expect(await followUp('/v1/today')).toBeNull();
  });

  it('shows a picture to the members of the group it was put in, and no one else', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-12T10:00:00Z');
    const { ana, sam, cat, madrid } = await twoGroups(h);
    const photo = await uploaded(h, ana);
    expect((await postPhotoLine(h, ana, { photoId: photo.id })).statusCode).toBe(400);
    const posted = await call(h, ana, 'POST', inGroup('/v1/groups/current/chat/photos', madrid), { photoId: photo.id });
    expect(posted.statusCode).toBe(201);
    expect((await readPhoto(h, cat, photo.id)).statusCode).toBe(200);
    expect((await readPhoto(h, sam, photo.id)).statusCode).toBe(404);
  });
});

describe('nothing of one group reaches a member of another', () => {
  it('holds no answer, line, push or word to Automatos for Lisbon with anything of Madrid', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2027-01-13T10:00:00Z');
    const { ana, sam, cat, lisbon, madrid } = await twoGroups(h);
    await putToken(h, sam, tokenFor('sam'));
    const markers = [madrid.id, 'Madrid Mornings', 'MARK-MADRID', cat.id, await memberIn(h, ana, madrid), await memberIn(h, cat, madrid)];
    await setTargets(h, ana, { sessionsAWeek: 3, dry: true });
    expect((await call(h, ana, 'POST', '/v1/check-ins', { ...SESSION, startedAt: '2027-01-13T07:00:00Z' })).statusCode).toBe(201);
    expect((await call(h, ana, 'PUT', '/v1/plans/2027-01-14', { part: 'evening', type: 'run' })).statusCode).toBe(204);
    expect((await call(h, ana, 'POST', inGroup('/v1/groups/current/chat/messages', madrid), { text: 'MARK-MADRID words' })).statusCode).toBe(201);
    expect((await call(h, ana, 'POST', inGroup('/v1/pint', madrid), { tell: 'group' })).statusCode).toBe(200);
    const item = (await call(h, ana, 'POST', '/v1/book', { content: { ...WORKOUT, title: 'MARK-MADRID legs' } })).json<{ item: { id: string } }>().item;
    expect((await call(h, ana, 'PUT', inGroup(`/v1/book/${item.id}/share`, madrid))).statusCode).toBe(204);
    const mention = { text: 'Trainer, what now?', mentions: [{ type: 'coach', coach: 'trainer' }] };
    expect((await call(h, sam, 'POST', '/v1/groups/current/chat/messages', mention)).statusCode).toBe(200);
    setClock(h, '2027-01-13T18:30:00Z');
    await h.jobs();
    setClock(h, '2027-01-17T19:00:00Z');
    await h.roundUps();
    await h.idle();
    const answers = await Promise.all(
      ['/v1/me', '/v1/groups/current', '/v1/today', '/v1/boards', '/v1/groups/current/chat', '/v1/book', '/v1/blocks'].map((url) => call(h, sam, 'GET', url)),
    );
    const room = (await rows('SELECT room_id FROM group_rooms WHERE group_id = $1', [lisbon.id]))[0] as { room_id: string };
    const toAutomatos = h.core.calls().filter((one) => one.url.includes(room.room_id) || JSON.stringify(one.body ?? null).includes(sam.id));
    const held = [
      ...answers.map((answer) => answer.payload),
      ...h.expo.sent.filter((message) => message.to === tokenFor('sam')).map((message) => JSON.stringify(message)),
      ...toAutomatos.map((one) => `${one.url} ${JSON.stringify(one.body ?? null)}`),
    ];
    expect(toAutomatos.length).toBeGreaterThan(0);
    for (const text of held) for (const marker of markers) expect(text).not.toContain(marker);
    for (const text of held) expect(text).not.toMatch(/\bCat\b/);
    // Lisbon's 18:00 push counts Lisbon's two: Ana trained, Sam did not.
    expect(pushedTo(h, tokenFor('sam'))).toContain(PUSH_WORDS.trainedToday(1, 2, 1));
  });
});
