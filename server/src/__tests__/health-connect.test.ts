// Nothing read from Health Connect reaches a coach (docs/api.md, "What a mentioned coach is given"): a
// check-in an Android phone read keeps its origin on the server, no app is answered with it, and it is
// left out of every fact Automatos is sent, with everything worked out from it. A check-in typed by
// hand still reaches the coaches, on Android too, and a group with no Android phone in it is given
// what it always was. The group itself sees every check-in, whatever phone it came from.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { json } from '../automatos/__tests__/support/fake-core.js';
import type { ChallengeKind } from '../challenges/kinds.js';
import { EVENT_WORDS, FACT_WORDS } from '../chat/words.js';
import { groupOf, postMessage, timeline } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { dayOf, inOneLeague, rivals, ROOMY } from './support/leagues.js';
import type { Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { answerDry, checkIn, getJson, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());
beforeEach(() => db.reset());

const MONDAY = '2027-01-04';
const TUESDAY = '2027-01-05';
const SUNDAY = '2027-01-10';
const RUN = Object.freeze({ startedAt: `${TUESDAY}T07:00:00Z`, minutes: 75, type: 'run', source: 'health' });
const ANDROID_RUN = Object.freeze({ ...RUN, origin: 'health_connect' });
const TYPED_SWIM = Object.freeze({ startedAt: `${TUESDAY}T06:00:00Z`, minutes: 45, type: 'swim', source: 'manual' });
const OKHTTP = Object.freeze({ 'user-agent': 'okhttp/4.9.2' });

type Two = Readonly<{ h: Harness; sam: Someone; bob: Someone; groupId: string }>;

/** Sam and Bob in a group in January 2027, on the morning of Tuesday 5th (Monday still open). */
async function two(): Promise<Two> {
  const h = await harness(db, { tuning: ROOMY });
  setClock(h, `${MONDAY}T06:00:00Z`);
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  setClock(h, `${TUESDAY}T10:00:00Z`);
  return { h, sam, bob, groupId: (await groupOf(h, sam)).id };
}

async function checksIn(h: Harness, who: Someone, payload: object, headers: object = {}): Promise<unknown> {
  const answer = await h.request({ method: 'POST', url: '/v1/check-ins', headers: { ...who.headers, ...headers }, payload });
  expect(answer.statusCode).toBeLessThan(300);
  await h.idle();
  return answer.json();
}

/** What Automatos was given with the last turn or round-up. */
function lastContext(h: Harness): string {
  const contexts = h.core.calls().flatMap(({ body }) => {
    const context = (body as Readonly<{ appContext?: unknown }> | undefined)?.appContext;
    return typeof context === 'string' ? [context] : [];
  });
  return contexts.at(-1) ?? '';
}

async function asksAuto({ h, sam }: Two): Promise<string> {
  const text = 'Auto, how are we doing?';
  expect((await postMessage(h, sam, { text, mentions: [{ type: 'coach', coach: 'auto' }] })).statusCode).toBe(200);
  return lastContext(h);
}

const rows = async () => (await db.query('SELECT source, origin, typed FROM check_ins ORDER BY recorded_at')).rows;

describe('where a check-in was read', () => {
  it('is kept from the Android app, and no app is answered with it', async () => {
    const { h, sam, bob } = await two();
    const answer = await checksIn(h, bob, ANDROID_RUN);
    expect(answer).toEqual({ checkIn: { date: TUESDAY, startedAt: '2027-01-05T07:00:00.000Z', minutes: 75, type: 'run', source: 'health' } });
    expect(await rows()).toEqual([{ source: 'health', origin: 'health_connect', typed: null }]);
    const page = await timeline(h, sam);
    expect(page.items.find((item) => item.type === 'check_in')?.data).toMatchObject({ type: 'run', minutes: 75, source: 'health', photo: null });
    const days = await getJson<unknown>(h, bob, `/v1/me/days?from=${MONDAY}&to=${TUESDAY}`);
    for (const seen of [page, days, await getJson<unknown>(h, sam, '/v1/today')]) expect(JSON.stringify(seen)).not.toMatch(/health_?connect|"typed"/i);
  });

  it('is none for an iPhone, and Health Connect for a health check-in from an Android phone that names none', async () => {
    const { h, sam, bob } = await two();
    await checksIn(h, sam, RUN, { 'user-agent': 'Fourteen/1 CFNetwork/3860.200.71 Darwin/25.1.0' });
    await checksIn(h, bob, RUN, OKHTTP);
    expect(await rows()).toEqual([
      { source: 'health', origin: null, typed: null },
      { source: 'health', origin: 'health_connect', typed: null },
    ]);
  });

  it('is refused on a typed check-in, and any other word for it', async () => {
    const { h, bob } = await two();
    for (const wrong of [{ ...TYPED_SWIM, origin: 'health_connect' }, { ...RUN, origin: 'apple' }]) {
      const answer = await checkIn(h, bob, wrong);
      expect([answer.statusCode, errorOf(answer).code]).toEqual([400, 'invalid_request']);
    }
    await checksIn(h, bob, TYPED_SWIM, OKHTTP);
    expect(await rows()).toEqual([{ source: 'manual', origin: null, typed: null }]);
  });
});

describe('a coach asked in the group', () => {
  it('is given nothing of a Health Connect check-in, and told there is a gap, never whose', async () => {
    const all = await two();
    await checksIn(all.h, all.bob, ANDROID_RUN);
    const context = await asksAuto(all);
    expect(context).not.toContain('checked in');
    expect(context).not.toContain('leads the week');
    expect(context).not.toContain('Nobody has scored');
    expect(context).toContain(FACT_WORDS.leftOut);
    expect(context.replace('"Bob" joined the group.', '')).not.toContain('Bob');
  });

  it('never says that nothing has happened when a line was left out', async () => {
    const all = await two();
    await db.query("UPDATE chat_events SET removed_at = now() WHERE type <> 'check_in'");
    expect(await asksAuto(all)).toContain(FACT_WORDS.noEvents);
    await checksIn(all.h, all.bob, ANDROID_RUN);
    await db.query("UPDATE chat_events SET removed_at = now() WHERE type NOT IN ('check_in')");
    const context = await asksAuto(all);
    expect(context).not.toContain(FACT_WORDS.noEvents);
    expect(context).not.toContain(FACT_WORDS.eventsHeading);
  });

  it('names a leader only when they lead with and without it', async () => {
    const all = await two();
    const { h, sam, bob } = all;
    for (const date of [MONDAY, TUESDAY]) expect((await answerDry(h, sam, date)).statusCode).toBe(200);
    await checksIn(h, bob, ANDROID_RUN);
    expect(await asksAuto(all)).toContain('"Sam" leads the week.');
    // now Bob shares the lead by what Health Connect gave: neither the tie nor "Sam leads" may be said
    expect((await answerDry(h, bob, TUESDAY)).statusCode).toBe(200);
    const context = await asksAuto(all);
    expect(context).not.toMatch(/leads? the week|share the lead/);
    expect(context).toContain(FACT_WORDS.leftOut);
  });

  it('is given a typed check-in on Android, and the typed one when Health Connect took its place', async () => {
    const all = await two();
    const { h, sam, bob } = all;
    await checksIn(h, bob, TYPED_SWIM, OKHTTP);
    const typed = await asksAuto(all);
    expect(typed).toContain('"Bob" checked in: a swim (self-reported).');
    expect(typed).toContain('"Bob" leads the week.');
    expect(typed).not.toContain(FACT_WORDS.leftOut);
    await checksIn(h, bob, ANDROID_RUN);
    expect(await rows()).toMatchObject([{ source: 'health', origin: 'health_connect', typed: { minutes: 45, type: 'swim' } }]);
    expect((await timeline(h, sam)).items.find((item) => item.type === 'check_in')?.data).toMatchObject({ type: 'run', source: 'health' });
    expect(await asksAuto(all)).toBe(typed);
  });

  it('is given what it always was in a group with no Android phone', async () => {
    const all = await two();
    await checksIn(all.h, all.bob, RUN);
    const context = await asksAuto(all);
    expect(context).toContain('"Bob" checked in: a run.');
    expect(context).toContain('"Bob" leads the week.');
    expect(context).not.toContain(FACT_WORDS.leftOut);
  });
});

describe('what is worked out from a check-in', () => {
  const setChallenge = async ({ h, groupId }: Two, kind: ChallengeKind) =>
    expect(await h.deps.chat.challenges.set(groupId, MONDAY, kind, h.clock.now)).not.toBeNull();
  const marks = async (type: string) =>
    (await db.query("SELECT data ? 'healthConnect' AS marked, seq::text AS seq FROM chat_events WHERE type = $1 AND removed_at IS NULL", [type])).rows as {
      marked: boolean;
      seq: string;
    }[];

  it("is kept from a coach with the week's challenge, and shown to the group", async () => {
    const all = await two();
    const { h, sam, bob } = all;
    await setChallenge(all, 'long_one');
    await checksIn(h, bob, ANDROID_RUN);
    const line = (await timeline(h, sam)).items.find((item) => item.type === 'challenge_done');
    expect(line?.data).toMatchObject({ kind: 'long_one', member: { displayName: 'Bob' } });
    expect(line?.data).not.toHaveProperty('healthConnect');
    expect(await asksAuto(all)).not.toContain("did this week's challenge");
  });

  it('puts the mark right without a new line for the app when it was done by a typed one first', async () => {
    const all = await two();
    const { h, bob } = all;
    await setChallenge(all, 'long_one');
    await checksIn(h, bob, { ...TYPED_SWIM, minutes: 90 });
    const [first] = await marks('challenge_done');
    expect(first?.marked).toBe(false);
    await checksIn(h, bob, ANDROID_RUN);
    expect(await marks('challenge_done')).toEqual([first]);
    // the typed one no longer kept under it: the same line, now one a coach is not given
    await db.query('UPDATE check_ins SET typed = NULL');
    await h.jobs();
    expect(await marks('challenge_done')).toEqual([{ marked: true, seq: first?.seq }]);
    expect(await asksAuto(all)).not.toContain("did this week's challenge");
  });

  it("is kept from Auto in the Sunday round-up, and from every coach in the week's crown", async () => {
    const all = await two();
    const { h, sam, bob } = all;
    expect((await answerDry(h, sam, TUESDAY)).statusCode).toBe(200);
    await checksIn(h, bob, ANDROID_RUN);
    expect((await answerDry(h, bob, TUESDAY)).statusCode).toBe(200);
    setClock(h, '2027-01-10T19:00:00Z');
    await h.roundUps();
    const roundUp = lastContext(h);
    expect(roundUp).toContain(FACT_WORDS.leftOut);
    expect(roundUp).not.toContain('Bob');
    expect(roundUp).not.toContain('leads the week');
    setClock(h, '2027-01-11T12:01:00Z');
    await h.roundUps();
    const crown = (await timeline(h, sam)).items.find((item) => item.type === 'crown' && item.data?.week === 2);
    expect(crown?.data).toEqual({ week: 2, holders: [expect.objectContaining({ displayName: 'Bob' })] });
    expect(await asksAuto(all)).not.toMatch(/won the crown|"Bob" holds the crown/);
  });

  it('is kept from Auto when the round-up is tried again after the check-in was taken back', async () => {
    const all = await two();
    const { h, sam, bob } = all;
    setClock(h, `${SUNDAY}T10:00:00Z`);
    for (const who of [sam, bob]) expect((await answerDry(h, who, SUNDAY)).statusCode).toBe(200);
    await checksIn(h, bob, { ...ANDROID_RUN, startedAt: `${SUNDAY}T07:00:00Z` });
    h.core.answerWith(() => Promise.resolve(json(503, {})));
    setClock(h, `${SUNDAY}T19:00:00Z`);
    await h.roundUps();
    h.core.answerAsCore();
    // the line was written with Bob leading by the run; then the run goes, and so does its row
    expect((await h.request({ method: 'DELETE', url: `/v1/check-ins/${SUNDAY}`, headers: bob.headers })).statusCode).toBe(204);
    await h.idle();
    setClock(h, `${SUNDAY}T19:31:00Z`);
    await h.roundUps();
    const roundUp = lastContext(h);
    expect(roundUp).toContain(FACT_WORDS.leftOut);
    expect(roundUp).not.toMatch(/leads? the week|share the lead/);
    // the group reads its table with no word of where a check-in was read, and a coach may still be
    // told there was a round-up: that line says nothing of anyone's
    const line = (await timeline(h, sam)).items.find((item) => item.type === 'round_up');
    expect(Object.keys(line?.data ?? {}).sort()).toEqual(['bars', 'people', 'week']);
    expect(await asksAuto(all)).toContain(EVENT_WORDS.roundUp);
  });

  it('marks no round-up in a group with no Android phone', async () => {
    const { h, bob } = await two();
    await checksIn(h, bob, RUN);
    setClock(h, `${SUNDAY}T19:00:00Z`);
    await h.roundUps();
    expect((await marks('round_up')).map(({ marked }) => marked)).toEqual([false]);
    expect(lastContext(h)).toContain('"Bob" leads the week.');
    expect(lastContext(h)).not.toContain(FACT_WORDS.leftOut);
  });

  it("is kept from Auto in the league's standing, and from every coach in the league's crown", async () => {
    const h = await harness(db, { tuning: ROOMY });
    setClock(h, `${TUESDAY}T10:00:00Z`);
    const groups = await rivals(h);
    await inOneLeague(h, groups);
    const { lisbon, madrid } = groups;
    await dayOf(h, [lisbon.owner, lisbon.member, madrid.owner, madrid.member], TUESDAY);
    for (const who of [lisbon.owner, lisbon.member]) await checksIn(h, who, ANDROID_RUN);
    setClock(h, '2027-01-10T19:00:00Z');
    await h.roundUps();
    await h.idle();
    const said = h.core.calls().map(({ body }) => JSON.stringify(body ?? ''));
    expect(said.filter((body) => body.includes('the league'))).toEqual([]);
    expect(said.filter((body) => body.includes('what Health Connect reads'))).toHaveLength(2);
    setClock(h, '2027-01-11T12:00:00Z');
    await h.jobs();
    await h.idle();
    const crown = (await timeline(h, madrid.owner)).items.find((item) => item.type === 'league_crown');
    expect(crown?.data).toEqual({ week: MONDAY, teams: ['Lisbon Lads'] });
    expect(await marks('league_crown')).toHaveLength(2);
    expect((await marks('league_crown')).every(({ marked }) => marked)).toBe(true);
    expect(await asksAuto({ h, sam: madrid.owner, bob: madrid.member, groupId: madrid.group.id })).not.toContain('league crown');
  });
});
