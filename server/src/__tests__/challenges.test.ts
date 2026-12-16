// The week's challenge through the routes and the jobs (docs/api.md, "The week's challenge"): set at
// 08:00 on the week's first day (once, on two servers), in a short week too, the
// push, Today's `challenge` and `challengesDone`, the `challenge_done` lines put right after a
// check-in and taken back with it, sharing and blocks, and the owner's one swap a week, which a
// member who keeps check-ins private never holds back. The minute's sync writes only when a line
// must change.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ChallengeKind } from '../challenges/kinds.js';
import { createChallengeStore } from '../challenges/store.js';
import type { Db, Queryable } from '../people/db.js';
import { block, groupOf, memberIdOf, pushedTo, putSharing, putToken, timeline, tokenFor, type TimelineItem } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { checkIn, getJson, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type Progress = Readonly<{ done: number; target: number; met: boolean }>;
type Ref = Readonly<{ memberId: string; displayName: string; you: boolean }>;
type ChallengeView = Readonly<{ kind: string; endsOn: string; you: Progress | null; doneBy: Ref[]; group: Progress | null; canSwap: boolean }>;
type Today = Readonly<{ challenge: ChallengeView | null; challengesDone: number }>;
type Three = Readonly<{ sam: Someone; bob: Someone; ana: Someone; groupId: string }>;

/** The second week of January 2027 (Monday 4 to Sunday 10): the first, 1 to 3, is short. */
const MONDAY = '2027-01-04';
const TUNING = { tuning: { writeBurst: 200 } };

/** Sam (owner), Bob and Ana in Sunday League (Lisbon, January 2027) at `at`, each with a token. */
async function three(h: Harness, at = '2027-01-04T07:00:00Z'): Promise<Three> {
  setClock(h, '2026-12-28T10:00:00Z');
  const { sam } = await seasonGroup(h);
  // A minute apart, so the group's order (by joining) is Sam, Bob, Ana and never a tie.
  setClock(h, '2026-12-28T10:01:00Z');
  const bob = await joinsNow(h, sam, 'Bob');
  setClock(h, '2026-12-28T10:02:00Z');
  const ana = await joinsNow(h, sam, 'Ana');
  for (const [who, name] of [[sam, 'sam'], [bob, 'bob'], [ana, 'ana']] as const) await putToken(h, who, tokenFor(name));
  setClock(h, at);
  return { sam, bob, ana, groupId: (await groupOf(h, sam)).id };
}

/** The week's challenge set by hand, before the job would pick one. */
async function setKind(h: Harness, groupId: string, kind: ChallengeKind): Promise<void> {
  expect(await h.deps.chat.challenges.set(groupId, MONDAY, kind, h.clock.now)).not.toBeNull();
}

const today = (h: Harness, who: Someone): Promise<Today> => getJson<Today>(h, who, '/v1/today');
const swap = (h: Harness, who: Someone) => h.request({ method: 'POST', url: '/v1/groups/current/challenge/swap', headers: who.headers });
const linesOf = (items: readonly TimelineItem[], type: string) => items.filter((item) => item.type === type);

async function trains(h: Harness, who: Someone, startedAt: string, minutes = 30, type = 'run'): Promise<void> {
  expect((await checkIn(h, who, { startedAt, minutes, type, source: 'manual' })).statusCode).toBeLessThan(300);
  await h.idle();
}

describe('setting the week’s challenge', () => {
  it('sets it at 08:00 on the week’s first day, once, with a line and a push to everyone', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob } = await three(h, '2027-01-04T07:59:00Z');
    await h.jobs();
    expect((await today(h, sam)).challenge).toBeNull();
    setClock(h, '2027-01-04T08:00:00Z');
    await Promise.all([h.jobs(), h.jobs()]);
    await h.jobs();
    const rows = await db.query('SELECT week_monday::text AS monday, kind, swapped FROM challenges');
    expect(rows.rows).toEqual([{ monday: MONDAY, kind: expect.any(String) as unknown, swapped: false }]);
    const lines = linesOf((await timeline(h, bob)).items, 'challenge_set');
    expect(lines.map((line) => line.data)).toEqual([{ kind: (rows.rows[0] as { kind: string }).kind }]);
    // The first week's round-up, due since Sunday, goes out in the same run of the jobs.
    const challengePushes = (name: string) => pushedTo(h, tokenFor(name)).filter((body) => body.includes('challenge'));
    for (const name of ['sam', 'bob', 'ana']) expect(challengePushes(name)).toEqual(["This week's challenge is up."]);
    expect((await today(h, bob)).challenge).toMatchObject({ endsOn: '2027-01-10', doneBy: [], canSwap: false });
    expect((await today(h, sam)).challenge?.canSwap).toBe(true);
  });

  it('sets one in a week of three days, of a kind there is time for', async () => {
    const h = await harness(db, TUNING);
    const { sam } = await three(h, '2027-01-01T12:00:00Z');
    await h.jobs();
    const { challenge } = await today(h, sam);
    expect(challenge?.endsOn).toBe('2027-01-03');
    expect(['four_days', 'mix_it_up']).not.toContain(challenge?.kind);
  });

  it('never sets last week’s again', async () => {
    const h = await harness(db, TUNING);
    const { groupId } = await three(h, '2027-01-11T09:00:00Z');
    await setKind(h, groupId, 'long_one');
    await h.jobs();
    const rows = await db.query("SELECT kind FROM challenges WHERE week_monday = '2027-01-11'");
    expect(rows.rows).toHaveLength(1);
    expect((rows.rows[0] as { kind: string }).kind).not.toBe('long_one');
  });

  it('keys a short first week by the season’s first day, and the next week never repeats it', async () => {
    const h = await harness(db, TUNING);
    setClock(h, '2026-12-28T10:00:00Z');
    const { sam } = await seasonGroup(h, 'Europe/Lisbon', { startsOn: '2027-01-05', endsOn: '2027-01-31' });
    setClock(h, '2027-01-05T08:00:00Z');
    await h.jobs();
    const first = await db.query('SELECT week_monday::text AS week, kind FROM challenges');
    expect(first.rows).toEqual([{ week: '2027-01-05', kind: expect.any(String) as unknown }]);
    expect((await today(h, sam)).challenge).toMatchObject({ endsOn: '2027-01-10', canSwap: true });
    setClock(h, '2027-01-11T08:00:00Z');
    await h.jobs();
    const next = await db.query("SELECT kind FROM challenges WHERE week_monday = '2027-01-11'");
    expect(next.rows).toHaveLength(1);
    expect((next.rows[0] as { kind: string }).kind).not.toBe((first.rows[0] as { kind: string }).kind);
  });
});

describe('who has done it', () => {
  it('writes a line when a member does it, shows them in doneBy, and takes it back with the check-in', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, groupId } = await three(h, '2027-01-05T10:00:00Z');
    await setKind(h, groupId, 'long_one');
    await trains(h, bob, '2027-01-05T08:00:00Z', 75);
    const bobId = await memberIdOf(h, bob);
    const page = await timeline(h, sam);
    expect(linesOf(page.items, 'challenge_done').map((line) => line.data)).toEqual([
      { member: { memberId: bobId, displayName: 'Bob', you: false }, kind: 'long_one', cheers: { count: 0, you: false, by: [] } },
    ]);
    const samsToday = await today(h, sam);
    expect(samsToday.challenge).toMatchObject({ kind: 'long_one', you: { done: 0, target: 1, met: false }, group: null, canSwap: false });
    expect(samsToday.challenge?.doneBy).toEqual([{ memberId: bobId, displayName: 'Bob', you: false }]);
    expect(await today(h, bob)).toMatchObject({ challenge: { you: { done: 1, target: 1, met: true } }, challengesDone: 1 });
    expect(samsToday.challengesDone).toBe(0);
    expect((await h.request({ method: 'DELETE', url: '/v1/check-ins/2027-01-05', headers: bob.headers })).statusCode).toBe(204);
    await h.idle();
    const poll = await timeline(h, sam, `?after=${page.after ?? ''}`);
    expect(poll.gone).toContain(linesOf(page.items, 'challenge_done')[0]?.id);
    expect((await today(h, sam)).challenge).toMatchObject({ doneBy: [], canSwap: true });
  });

  it('shows a member who does not share check-ins to nobody else, but to themselves', async () => {
    const h = await harness(db, TUNING);
    const { sam, ana, groupId } = await three(h, '2027-01-05T10:00:00Z');
    await setKind(h, groupId, 'long_one');
    await putSharing(h, ana, { checkIns: false, dryDays: true, tellOnCheckIn: true });
    await trains(h, ana, '2027-01-05T08:00:00Z', 75);
    expect((await today(h, sam)).challenge?.doneBy).toEqual([]);
    expect(linesOf((await timeline(h, sam)).items, 'challenge_done')).toEqual([]);
    expect((await today(h, ana)).challenge).toMatchObject({ you: { met: true }, doneBy: [{ displayName: 'Ana', you: true }] });
  });

  it('shows nobody blocked either way', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, groupId } = await three(h, '2027-01-05T10:00:00Z');
    await setKind(h, groupId, 'long_one');
    await trains(h, bob, '2027-01-05T08:00:00Z', 75);
    await block(h, bob, await memberIdOf(h, sam));
    expect((await today(h, sam)).challenge?.doneBy).toEqual([]);
    expect(linesOf((await timeline(h, sam)).items, 'challenge_done')).toEqual([]);
  });

  it('everyone_trains: done by the group, with one line and no member, once every sharer has trained', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, ana, groupId } = await three(h, '2027-01-05T10:00:00Z');
    await setKind(h, groupId, 'everyone_trains');
    await trains(h, sam, '2027-01-05T07:00:00Z');
    await trains(h, bob, '2027-01-05T07:00:00Z');
    // Nobody has done it until the whole group has, so the owner may still swap it.
    expect((await today(h, sam)).challenge).toMatchObject({ you: null, group: { done: 2, target: 3, met: false }, canSwap: true });
    await trains(h, ana, '2027-01-05T07:00:00Z');
    expect((await today(h, sam)).challenge).toMatchObject({ group: { done: 3, target: 3, met: true }, canSwap: false });
    expect((await today(h, sam)).challenge?.doneBy.map((ref) => ref.displayName)).toEqual(['Sam', 'Bob', 'Ana']);
    expect(linesOf((await timeline(h, bob)).items, 'challenge_done').map((line) => line.data)).toEqual([{ member: null, kind: 'everyone_trains' }]);
    expect((await today(h, ana)).challengesDone).toBe(1);
  });

  it('is put right by the jobs too: a member who stops sharing leaves the group’s count', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, ana, groupId } = await three(h, '2027-01-05T10:00:00Z');
    await setKind(h, groupId, 'everyone_trains');
    await trains(h, sam, '2027-01-05T07:00:00Z');
    await trains(h, bob, '2027-01-05T07:00:00Z');
    await putSharing(h, ana, { checkIns: false, dryDays: true, tellOnCheckIn: true });
    await h.jobs();
    expect((await today(h, sam)).challenge?.group).toEqual({ done: 2, target: 2, met: true });
    expect(linesOf((await timeline(h, bob)).items, 'challenge_done')).toHaveLength(1);
  });
});

describe('the swap', () => {
  it('is the owner’s, once a week, while nobody has done it', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, groupId } = await three(h, '2027-01-05T10:00:00Z');
    expect(errorOf(await swap(h, sam)).code).toBe('challenge_settled');
    await setKind(h, groupId, 'early_bird');
    const page = await timeline(h, bob);
    const refused = await swap(h, bob);
    expect(refused.statusCode).toBe(403);
    expect(errorOf(refused).code).toBe('owner_only');
    const swapped = await swap(h, sam);
    expect(swapped.statusCode).toBe(200);
    expect(swapped.json<Today>().challenge).toMatchObject({ kind: 'lunch_break', canSwap: false });
    const poll = await timeline(h, bob, `?after=${page.after ?? ''}`);
    expect(linesOf(poll.items, 'challenge_set').map((line) => line.data)).toEqual([{ kind: 'lunch_break' }]);
    expect(errorOf(await swap(h, sam)).code).toBe('challenge_settled');
    expect(h.expo.sent.filter((message) => message.body.includes('challenge'))).toEqual([]);
  });

  it('is not held back by a member who keeps check-ins private, and puts that member’s own line right', async () => {
    const h = await harness(db, TUNING);
    const { sam, ana, groupId } = await three(h, '2027-01-05T10:00:00Z');
    await setKind(h, groupId, 'long_one');
    await putSharing(h, ana, { checkIns: false, dryDays: true, tellOnCheckIn: true });
    await trains(h, ana, '2027-01-05T08:00:00Z', 75);
    expect((await today(h, ana)).challenge).toMatchObject({ you: { met: true } });
    expect((await today(h, sam)).challenge).toMatchObject({ doneBy: [], canSwap: true });
    const swapped = await swap(h, sam);
    expect(swapped.statusCode).toBe(200);
    expect(swapped.json<Today>().challenge?.kind).toBe('four_days');
    expect((await today(h, ana)).challenge).toMatchObject({ kind: 'four_days', you: { done: 1, target: 4, met: false } });
    const anas = await db.query("SELECT data ->> 'kind' AS kind, removed_at IS NOT NULL AS removed FROM chat_events WHERE type = 'challenge_done' AND member_id = $1", [
      await memberIdOf(h, ana),
    ]);
    expect(anas.rows).toEqual([{ kind: 'long_one', removed: true }]);
  });

  it('is refused once someone has done it', async () => {
    const h = await harness(db, TUNING);
    const { sam, bob, groupId } = await three(h, '2027-01-05T10:00:00Z');
    await setKind(h, groupId, 'long_one');
    await trains(h, bob, '2027-01-05T08:00:00Z', 75);
    const refused = await swap(h, sam);
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused).code).toBe('challenge_settled');
  });
});

describe('the minute’s sync', () => {
  it('opens no transaction (and takes no lock) when the lines already say who has done it', async () => {
    const h = await harness(db, TUNING);
    const { bob, groupId } = await three(h, '2027-01-05T10:00:00Z');
    await setKind(h, groupId, 'long_one');
    let opened = 0;
    const counting: Db = {
      query: (text: string, params?: readonly unknown[]) => db.query(text, params),
      transaction: <T>(work: (tx: Queryable) => Promise<T>): Promise<T> => {
        opened += 1;
        return db.transaction(work);
      },
      close: () => Promise.resolve(),
    };
    const store = createChallengeStore(counting);
    const bobDone = { members: [await memberIdOf(h, bob)], group: false };
    await store.syncDone(groupId, MONDAY, 'long_one', { members: [], group: false }, h.clock.now);
    expect(opened).toBe(0);
    await store.syncDone(groupId, MONDAY, 'long_one', bobDone, h.clock.now);
    expect(opened).toBe(1);
    await store.syncDone(groupId, MONDAY, 'long_one', bobDone, h.clock.now);
    expect(opened).toBe(1);
    await store.syncDone(groupId, MONDAY, 'long_one', { members: [], group: false }, h.clock.now);
    expect(opened).toBe(2);
    expect((await db.query("SELECT removed_at IS NOT NULL AS removed FROM chat_events WHERE type = 'challenge_done'")).rows).toEqual([{ removed: true }]);
  });
});
