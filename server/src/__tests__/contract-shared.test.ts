// PRD-009's contract, held to the examples the app's tests read too (server/contract/*.json): every
// answer in them is one the server's schemas allow, every good body is taken and every bad one is
// refused, and each route not built yet answers 503 not_ready behind the consent gate.

import { readFileSync } from 'node:fs';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { recipePicture, workoutPicture } from '../book/picture-schemas.js';
import { eventDataOf } from '../chat/event-data.js';
import { SHARED_CONSENT_VERSION } from '../consent/store.js';
import { hasSharedConsent, refuseWithoutSharedConsent } from '../consent/shared.js';
import { addBody, dinnerTonight, groupDinnersAnswer, listItemAnswer, shareBody, tickBody } from '../dinners/shared-schemas.js';
import { PUSH_WORDS } from '../push/words.js';
import { memberRef, openBody, progressBody, STEPS_MAX, stepsOf, togetherNowAnswer, togetherToday, togetherView } from '../together/schemas.js';
import { report } from './support/actions.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { filled, readManifest } from './support/manifest.js';
import { consented } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { seasonGroup } from './support/season.js';

type Cases = Readonly<{ good: readonly unknown[]; bad: readonly unknown[] }>;
type Taker = Readonly<{ safeParse: (value: unknown) => Readonly<{ success: boolean }> }>;

const read = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../../contract/${name}.json`, import.meta.url), 'utf8')) as T;
const together = read<{
  source: Cases;
  progress: Cases;
  rooms: Record<string, object>;
  today: readonly unknown[];
  line: { title: string; people: readonly { memberId: string }[] };
  push: { by: string; title: string; body: string };
}>('together');
const dinners = read<{ share: Cases; tick: Cases; add: Cases; answer: object; item: object; tonight: readonly unknown[]; line: { week: string } }>('group-dinners');
const pictures = read<{ recipe: Cases; workout: Cases }>('pictures');

function held(schema: Taker, cases: Cases): void {
  for (const one of cases.good) expect(schema.safeParse(one).success, JSON.stringify(one)).toBe(true);
  for (const one of cases.bad) expect(schema.safeParse(one).success, JSON.stringify(one)).toBe(false);
}

describe('the examples both sides are held to', () => {
  it('train together: the bodies, every state of a room, Today, the line and the push', () => {
    held({ safeParse: (workout) => openBody.safeParse({ workout }) }, together.source);
    held(progressBody, together.progress);
    for (const [name, room] of Object.entries(together.rooms)) {
      const parsed = togetherView.safeParse(room);
      expect(parsed.error?.issues ?? [], name).toEqual([]);
      for (const one of parsed.data?.people ?? []) expect(one.steps).toBe(stepsOf(parsed.data!.content));
      expect(togetherNowAnswer.safeParse({ together: room }).success).toBe(true);
    }
    expect(togetherNowAnswer.safeParse({ together: null }).success).toBe(true);
    for (const one of together.today) expect(togetherToday.nullable().safeParse(one).success).toBe(true);
    expect(eventDataOf('together', { title: together.line.title, people: together.line.people.map((one) => one.memberId) })).not.toBeNull();
    for (const one of together.line.people) expect(memberRef.safeParse(one).success).toBe(true);
    expect(PUSH_WORDS.together(together.push.by, together.push.title)).toBe(together.push.body);
  });

  it('a room refuses what cannot be: a step past the last, minutes before the end, a start while it waits', () => {
    const going = together.rooms.going as { people: readonly object[] };
    const withFirst = (part: object) => ({ ...going, people: [{ ...going.people[0], ...part }] });
    expect(togetherView.safeParse(withFirst({})).success).toBe(true);
    for (const wrong of [{ step: 13 }, { minutes: 4 }, { state: 'done', minutes: null }, { kilos: 40 }]) {
      expect(togetherView.safeParse(withFirst(wrong)).success, JSON.stringify(wrong)).toBe(false);
    }
    expect(togetherView.safeParse({ ...going, state: 'waiting' }).success).toBe(false);
    expect(togetherView.safeParse({ ...together.rooms.waiting, state: 'going' }).success).toBe(false);
    expect(STEPS_MAX).toBe(3 * 10 * 12);
  });

  it("a group's dinners: the bodies, the week with its list, a thing on it, Today and the line", () => {
    held(shareBody, dinners.share);
    held(tickBody, dinners.tick);
    held(addBody, dinners.add);
    expect(groupDinnersAnswer.safeParse(dinners.answer).error?.issues ?? []).toEqual([]);
    expect(listItemAnswer.safeParse(dinners.item).success).toBe(true);
    for (const one of dinners.tonight) expect(dinnerTonight.nullable().safeParse(one).success).toBe(true);
    expect(eventDataOf('dinners_shared', { week: dinners.line.week })).not.toBeNull();
  });

  it('the pictures of a recipe and a workout', () => {
    held(recipePicture, pictures.recipe);
    held(workoutPicture, pictures.workout);
  });
});

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

/** The routes the contract names that nothing answers yet: each leaves this list as it is built. */
const NOT_BUILT = readManifest().filter(
  ({ path }) => path.startsWith('/v1/together') || path.startsWith('/v1/groups/current/dinners') || path.startsWith('/v1/book/library/pictures'),
);

describe('what is not built yet', () => {
  it('answers 503 not_ready on every route, and to a report of a room or of a group’s dinners', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    expect(NOT_BUILT).toHaveLength(14);
    for (const { method, path } of NOT_BUILT) {
      const answer = await h.request({ method, url: filled(path, 'x'), headers: sam.headers });
      expect([path, answer.statusCode, errorOf(answer).code]).toEqual([path, 503, 'not_ready']);
    }
    const id = '5b0f2c1e-0000-4000-8000-000000000010';
    for (const type of ['together', 'dinners']) {
      expect(errorOf(await report(h, sam, { target: { type, id }, reason: 'offensive' })).code).toBe('not_ready');
      expect(errorOf(await report(h, sam, { target: { type, id: 'x' }, reason: 'offensive' })).code).toBe('invalid_request');
    }
  });

  it('says so with null in Today', async () => {
    const h = await harness(db);
    const { sam } = await seasonGroup(h);
    expect((await h.request({ method: 'GET', url: '/v1/today', headers: sam.headers })).json()).toMatchObject({ together: null, dinnerTonight: null });
  });
});

describe('the wording 2027-06', () => {
  const agree = (h: Harness, headers: Record<string, string>, version: string) =>
    h.request({ method: 'POST', url: '/v1/consent', headers, payload: { version } });
  const consentOf = async (h: Harness, headers: Record<string, string>) =>
    (await h.request({ method: 'GET', url: '/v1/me', headers })).json<{ consent: Record<string, unknown> }>().consent;

  it('only adds: consent.shared follows it, every earlier part is on record with it, and current stays', async () => {
    const h = await harness(db);
    const ana = await consented(h, 'Ana');
    await agree(h, ana.headers, '2027-05');
    expect(await consentOf(h, ana.headers)).toMatchObject({ current: '2027-03', more: true, shared: false });
    const refused = await refuseWithoutSharedConsent(h.deps, ana.id as never).catch((error: unknown) => error);
    expect(refused).toMatchObject({ status: 403, code: 'shared_consent_required' });
    expect((await agree(h, ana.headers, SHARED_CONSENT_VERSION)).statusCode).toBe(200);
    expect(await consentOf(h, ana.headers)).toEqual({
      agreed: true, version: '2027-06', current: '2027-03', photos: true, health: true, activity: true, more: true, shared: true,
    });
    expect(await hasSharedConsent(h.deps, ana.id as never)).toBe(true);
    await refuseWithoutSharedConsent(h.deps, ana.id as never);
  });
});
