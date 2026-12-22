// What leaves the phone (PRD 6.12, US-109, D11; PRD-003 section 8): every request body the app can
// send, walked key by key, carries no weight, kilos, place or route, and no query string names one.
// Two things about health may go, each in one request only: the percent change in weight, as
// `percent`, in PUT /v1/me/weight-share alone (US-303), and the week's averages, as `week`, in a
// private coach turn alone (US-305: its `restingHeartRate` is the one heart rate key anywhere).
// Steps and distance shared with a group go as one `total` for a `week`, in PUT
// /v1/me/activity-share/{kind} alone: never a day, a session or a reading.
// Each call is run over a fake server that refuses everything (the body is sent all the same), and
// every POST, PUT and PATCH in every src/**/routes.ts table must be run here: a new route that can
// carry a body fails this test until its call is added below, so part 2's calls are held by it too.

import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  copyToMine,
  keepInBook,
  requestRecipeDraft,
  requestWorkoutDraft,
  shareWithGroup,
} from '../../book/api';
import { RECIPE, WORKOUT } from '../../book/__tests__/fixtures';
import { takeBackBigNight, tellBigNight } from '../../big-nights/api';
import { addToList, shareDinners, tickOnList } from '../../group-dinners/api';
import { joinRoom, leaveRoom, openRoom, sendProgress, startRoom } from '../../together/api';
import { swapChallenge } from '../../challenge/api';
import { deleteDinners, keepDinners, requestDinnersDraft } from '../../dinners/api';
import { DINNERS, MONDAY } from '../../dinners/__tests__/fixtures';
import { setCheer } from '../../cheers/api';
import { postChatMessage } from '../../chat/api';
import { postChatPhoto } from '../../chat/photo-api';
import { putCheckInPhoto, uploadPhoto } from '../../photos/api';
import { preparedForTest } from '../../photos/__tests__/prepared';
import { searchLibrary } from '../../library/api';
import { lookUpMoves } from '../../moves/api';
import { askFigure } from '../../recipe-figures/api';
import { setPlan } from '../../plans/api';
import { keepProgramme, requestProgrammeDraft } from '../../programmes/api';
import { PROGRAMME } from '../../programmes/__tests__/fixtures';
import { sendTurn } from '../../coaches/api';
import { agree } from '../../consent/consent';
import {
  addSeason,
  cancelInvite,
  changeGroup,
  joinGroup,
  moveSeason,
  newInvite,
  startGroup,
} from '../../group/api';
import { JANUARY_2027 } from '../../group/__tests__/fixtures';
import { saveName } from '../../onboarding/name';
import { pressPint } from '../../pint/api';
import { fakeServer } from '../../onboarding/__tests__/fake-server';
import { saveTargets } from '../../targets/targets';
import { answerDry, checkInByHand, checkInFromHealth, takeBackCheckIn } from '../../today/api';
import { createApiClient, type ApiClient } from '../client';
import { fakeTransport, reply, SERVER } from './fake-transport';
import { block, unblock } from '../../blocks/api';
import { deleteAll } from '../../erase/api';
import { deleteGoalShare, putGoalShare, removeGoal, saveGoal } from '../../goal/api';
import { countInLeague, joinLeague, leaveLeague, startLeague, takeTeamOut } from '../../league/api';
import { leaveGroup, removeMember } from '../../leaving/api';
import { registerPushToken, saveNotifications, unregisterPushToken } from '../../push/api';
import { sendReport } from '../../reports/api';
import { saveSharing, saveTellOnStart } from '../../sharing/api';
import { tellTrainingNow } from '../../training-now/tell';
import { saveCounting } from '../../counting/api';
import { deleteActivityShare, putActivityShare } from '../../activity-share/api';
import { deleteWeightShare, putWeightShare } from '../../weight-share/api';
import { askProposal, dropDays, keepWeekPlan } from '../../week-plan/api';

const SRC = join(__dirname, '..', '..');

/** Words a key may never be made of, matched word by word ("bodyWeightKg", "heart_rate"). */
const BANNED_WORDS = new Set([
  'weight',
  'weights',
  'kilo',
  'kilos',
  'kg',
  'kgs',
  'percent',
  'percentage',
  'place',
  'places',
  'route',
  'routes',
]);
/** What the phone alone holds of a programme and of a set (PRD-004 US-412): never a key of a body. */
const PHONE_ONLY_KEYS: ReadonlySet<string> = new Set([
  'step',
  'upIn',
  'doneAt',
  'startedOn',
  'following',
  'hit',
  'skipped',
  'full',
]);
/**
 * The one place a `step` may go (PRD-009 US-903): the move of the workout the person is on, by its
 * number, in a room they joined. Where they are in a programme is still in no body.
 */
const ROOM_PROGRESS = /^POST \/v1\/together\/[^/]+\/progress$/;
/** Run together, whatever the case: "heartRate", "HEART_RATE", "bodyweight". */
const BANNED_RUNS = ['heartrate', 'weight', 'kilo', 'percent'];

function wordsOf(key: string): readonly string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s_\-.]+/)
    .map((word) => word.toLowerCase())
    .filter((word) => word.length > 0);
}

function isBanned(key: string): boolean {
  const run = key.replace(/[\s_\-.]+/g, '').toLowerCase();
  return (
    wordsOf(key).some((word) => BANNED_WORDS.has(word)) ||
    BANNED_RUNS.some((each) => run.includes(each))
  );
}

/** Every key in a body, at any depth, with where it sits ("season.startsOn"). */
function keysOf(value: unknown, at = ''): readonly Readonly<{ key: string; at: string }>[] {
  if (Array.isArray(value)) return value.flatMap((item, index) => keysOf(item, `${at}[${index}]`));
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, inner]) => {
    const here = at === '' ? key : `${at}.${key}`;
    return [{ key, at: here }, ...keysOf(inner, here)];
  });
}

function bannedKeys(body: unknown, allowed: readonly string[] = []): readonly string[] {
  return keysOf(body)
    .filter((each) => isBanned(each.key) && !allowed.includes(each.at))
    .map((each) => each.at);
}

/** The one place each health figure may go: the call, and the key where it sits. */
const HEALTH_FIGURES: readonly Readonly<{ call: RegExp; at: string }>[] = [
  { call: /^PUT \/v1\/me\/weight-share$/, at: 'percent' },
  { call: /^POST \/v1\/coaches\/(auto|trainer|physio|sleep)\/turns$/, at: 'week.restingHeartRate' },
];

const allowedFor = (call: string) =>
  HEALTH_FIGURES.filter((each) => each.call.test(call)).map((each) => each.at);

/** Every call the app makes, each with the fullest body it can send. */
const CALLS: readonly ((client: ApiClient) => Promise<unknown>)[] = [
  (client) => agree(client),
  (client) => saveName(client, 'Sam'),
  (client) =>
    startGroup(client, {
      name: 'January, lads',
      timeZone: 'Europe/Lisbon',
      season: JANUARY_2027,
      forfeit: 'Last place buys dinner.',
    }),
  (client) => changeGroup(client, { targets: { sessions: 65, dryDays: 155 }, forfeit: 'Dinner' }),
  (client) => changeGroup(client, { targets: { sessions: null, dryDays: null }, forfeit: null }),
  (client) => newInvite(client),
  (client) => cancelInvite(client),
  (client) => addSeason(client, { startsOn: '2026-12-15', endsOn: '2026-12-31' }),
  (client) => moveSeason(client, 's-1', JANUARY_2027),
  (client) => joinGroup(client, 'K7M2QX'),
  (client) => saveTargets(client, { sessionsAWeek: 4, dry: true }),
  (client) => answerDry(client, '2027-01-17', 'dry'),
  (client) => answerDry(client, '2027-01-17', 'drink'),
  (client) =>
    checkInByHand(client, { startedAt: '2027-01-17T07:30:00.000Z', minutes: 45, type: 'run' }),
  (client) =>
    checkInFromHealth(
      client,
      { startedAt: '2027-01-17T07:30:00.000Z', minutes: 600, type: 'strength' },
      'apple',
    ),
  (client) =>
    checkInFromHealth(
      client,
      { startedAt: '2027-01-17T07:30:00.000Z', minutes: 600, type: 'strength' },
      'health-connect',
    ),
  (client) => takeBackCheckIn(client, '2027-01-17'),
  (client) => changeGroup(client, { banter: 'merciless' }),
  (client) => sendTurn(client, 'trainer', 'What should I do on Saturday?'),
  (client) => pressPint(client, 'auto'),
  (client) => pressPint(client, 'group'),
  (client) =>
    postChatMessage(client, {
      text: '@Trainer what should @Bob do on Saturday?',
      mentions: [
        { type: 'coach', coach: 'trainer' },
        { type: 'member', memberId: 'm-bob' },
      ],
      replyTo: 'msg-1',
    }),
  (client) =>
    postChatMessage(client, {
      text: '@Chef what is in this?',
      mentions: [{ type: 'coach', coach: 'chef' }],
      replyTo: null,
      photo: { photoId: 'p-1', alt: 'A bowl of porridge' },
    }),
  (client) => sendTurn(client, 'chef', 'Is this a good breakfast?', undefined, 'p-1'),
  (client) => uploadPhoto(client, preparedForTest(), 'b1c2d3e4-0000-4000-8000-000000000001'),
  (client) => postChatPhoto(client, { photoId: 'p-1', caption: 'Leg day.', alt: 'A squat rack' }),
  (client) => putCheckInPhoto(client, '2027-01-17', { photoId: 'p-1', alt: 'After the run' }),
  (client) => registerPushToken(client, 'ExponentPushToken[abc]', 'ios'),
  (client) => unregisterPushToken(client, 'ExponentPushToken[abc]'),
  (client) =>
    saveNotifications(client, {
      friendsCheckIns: false,
      quietHours: { from: '22:00', to: '07:00' },
      muted: true,
      friendsTrainingNow: false,
    }),
  (client) => saveSharing(client, { checkIns: false, dryDays: true, tellOnCheckIn: false }),
  // PRD-003: Step back, Share as percent and the week
  (client) =>
    saveSharing(client, {
      checkIns: true,
      dryDays: true,
      tellOnCheckIn: true,
      steppedBack: true,
      weight: { counts: -1.6 },
    }),
  // PRD-004 US-417: a yes or a no
  (client) => saveCounting(client, false),
  (client) => putWeightShare(client, -2.4, 'g-1'),
  (client) => putWeightShare(client, -2.4, 'g-1', { start: true }),
  (client) => deleteWeightShare(client, 'g-1'),
  (client) => putActivityShare(client, 'steps', { week: '2027-01-11', total: 41300 }),
  (client) =>
    putActivityShare(client, 'distance', { week: '2027-01-11', total: 12400 }, { start: true }),
  (client) => deleteActivityShare(client, 'steps'),
  (client) =>
    sendTurn(client, 'trainer', 'Legs are heavy today.', undefined, undefined, {
      sessions: { count: 4, minutes: 190 },
      sleepMinutes: 400,
      restingHeartRate: 61,
      steps: 8200,
    }),
  (client) => leaveGroup(client),
  (client) => removeMember(client, 'm-2'),
  (client) =>
    sendReport(client, {
      target: { kind: 'item', itemId: 'i-1' },
      reason: 'offensive',
      note: 'Not on.',
    }),
  (client) =>
    sendReport(client, {
      target: { kind: 'reply', coach: 'trainer', replyId: 'r-1' },
      reason: 'inaccurate',
      note: 'Wrong.',
    }),
  (client) => block(client, 'm-2'),
  (client) => unblock(client, 'm-2'),
  (client) => deleteAll(client),
  // PRD-002 part B: the book, the challenge, cheers and plans
  (client) =>
    requestWorkoutDraft(client, {
      minutes: 30,
      kit: 'dumbbells',
      focus: 'full_body',
      note: 'Bad knee, go easy on the lunges.',
    }),
  (client) => requestWorkoutDraft(client, { text: 'Something quick for the hotel room.' }),
  (client) =>
    requestRecipeDraft(client, { minutes: 30, serves: 4, have: 'Chicken, rice', avoid: 'Nuts' }),
  (client) => requestRecipeDraft(client, { text: 'A quick dinner with lots of veg.' }),
  (client) => keepInBook(client, WORKOUT, 'trainer'),
  (client) => keepInBook(client, RECIPE, 'app'),
  (client) => shareWithGroup(client, 'b-1'),
  (client) => copyToMine(client, 'b-1'),
  // PRD-004: a recipe from a photo, and Chef's dinners
  (client) => requestRecipeDraft(client, { photoId: 'p-1', minutes: 30, serves: 2, avoid: 'Nuts' }),
  (client) =>
    requestDinnersDraft(client, {
      week: MONDAY,
      nights: 5,
      serves: 2,
      minutes: 30,
      have: 'Rice, eggs',
      avoid: 'Nuts',
      leftovers: true,
    }),
  (client) => keepDinners(client, MONDAY, DINNERS),
  (client) => deleteDinners(client, MONDAY),
  (client) => swapChallenge(client),
  (client) => setCheer(client, 'e-1', true),
  (client) => setPlan(client, '2027-01-18', { part: 'evening', type: 'run' }),
  (client) =>
    sendReport(client, {
      target: { kind: 'book', itemId: 'b-1' },
      reason: 'inaccurate',
      note: 'That is not safe.',
    }),
  (client) =>
    sendReport(client, {
      target: { kind: 'library', itemId: 'chef-lentil-soup' },
      reason: 'inaccurate',
      note: 'That is not safe.',
    }),
  // PRD-004: how to do a workout's moves, asked for by their names alone
  (client) => lookUpMoves(client, ['Goblet squat', 'Plank']),
  // PRD-006: the moves library's search, its words and two filters, about no person
  (client) => searchLibrary(client, { search: 'squat', muscle: 'Quads', kit: 'Barbell' }, 40),
  // PRD-005 US-506: a recipe's figure, asked for by its portions and foods' numbers alone
  (client) => askFigure(client, { serves: 2, foods: [{ id: 12345, grams: 200 }] }),
  // PRD-004 US-411: a programme asked for by choices and a line, and kept as Trainer wrote it
  (client) =>
    requestProgrammeDraft(client, {
      weeks: 4,
      sessionsAWeek: 3,
      minutes: 30,
      kit: 'dumbbells',
      focus: 'full_body',
      note: 'Bad knee, go easy on the lunges.',
    }),
  (client) => keepProgramme(client, PROGRAMME),
  // PRD-004 US-413: a start told to the group carries nothing at all
  (client) => tellTrainingNow(client),
  (client) => saveTellOnStart(client, { checkIns: true, dryDays: true, tellOnCheckIn: true }, true),
  // PRD-004: the week suggested, kept and taken back
  (client) => askProposal(client, '2027-01-18', ['2027-01-22']),
  (client) =>
    keepWeekPlan(client, '2027-01-18', [{ date: '2027-01-20', part: 'evening', type: 'run' }]),
  (client) => keepWeekPlan(client, '2027-01-18', []),
  (client) => dropDays(client, ['2027-01-20']),
  // PRD-004 US-403: a big night told to a group, and taken back. One kept as "Just me" has no call.
  (client) => tellBigNight(client, '2027-01-23', 'night_out'),
  (client) => takeBackBigNight(client, '2027-01-23'),
  // PRD-004 US-408: a league, counting in it, and a report of a team's name
  (client) => startLeague(client, { name: 'Office Cup', weeks: 4, starts: 'this_week' }),
  (client) => joinLeague(client, 'K7M2QX'),
  (client) => leaveLeague(client),
  (client) => takeTeamOut(client, 't-2'),
  (client) => countInLeague(client, true),
  (client) =>
    sendReport(client, {
      target: { kind: 'team', teamId: 't-2' },
      reason: 'offensive',
      note: 'That name.',
    }),
  // PRD-004 US-410: the group's goal, and the one figure a person adds to it
  (client) => saveGoal(client, { title: 'Porto trip', currency: '€', target: 500 }),
  (client) => removeGoal(client),
  (client) => putGoalShare(client, { amount: 54, currency: '€' }),
  (client) => putGoalShare(client, { amount: 54, currency: '€' }, { start: true }),
  (client) => deleteGoalShare(client),
  // PRD-009 US-903: a room, by which workout and never the workout, and the move the person is on
  (client) => openRoom(client, { type: 'programme', id: 'p-1', session: 0 }),
  (client) => joinRoom(client, 'r-1'),
  (client) => startRoom(client, 'r-1'),
  (client) => sendProgress(client, 'r-1', { state: 'going', step: 6 }),
  (client) => leaveRoom(client, 'r-1'),
  // PRD-009 US-904: the week's dinners shared, never sent, and one list
  (client) => shareDinners(client, MONDAY, false),
  (client) => tickOnList(client, MONDAY, 'i-1', { ticked: true, at: '2027-02-01T17:20:11.000Z' }),
  (client) => addToList(client, MONDAY, { aisle: 'other', item: 'Milk', amount: '2 litres' }),
];

async function sendEveryCall() {
  const server = fakeServer({});
  for (const call of CALLS) await call(server.client).catch(() => undefined);
  return server;
}

/** Every call again, keeping each request's whole address. */
async function sendEveryCallWithUrls(): Promise<Readonly<{ urls: readonly string[] }>> {
  const transport = fakeTransport(() => reply(404, JSON.stringify({ error: { code: 'x' } })));
  const client = createApiClient({ server: SERVER, getToken: async () => 'token', transport });
  for (const call of CALLS) await call(client).catch(() => undefined);
  return { urls: transport.calls.map((request) => request.url) };
}

type RouteEntry = Readonly<{ method: string; path: string; file: string }>;

function routeFiles(dir: string): readonly string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : routeFiles(path);
    return entry.name === 'routes.ts' ? [path] : [];
  });
}

function isRoute(value: unknown): value is Readonly<{ method: string; path: string }> {
  if (value === null || typeof value !== 'object') return false;
  const { method, path } = value as Record<string, unknown>;
  return typeof method === 'string' && typeof path === 'string' && path.startsWith('/v1/');
}

async function everyRoute(): Promise<readonly RouteEntry[]> {
  const tables = await Promise.all(
    routeFiles(SRC).map(async (file) => ({ file, module: (await import(file)) as object })),
  );
  return tables.flatMap(({ file, module }) =>
    Object.values(module).flatMap((table: unknown) =>
      table !== null && typeof table === 'object'
        ? Object.values(table)
            .filter(isRoute)
            .map((route) => ({ ...route, file: relative(SRC, file) }))
        : [],
    ),
  );
}

function matches(route: RouteEntry, call: string): boolean {
  const pattern = route.path.replace(/\{[^}]+\}/g, '[^/]+');
  return new RegExp(`^${route.method} ${pattern}$`).test(call);
}

describe('what a request body may carry', () => {
  it('finds a banned key at any depth, in any spelling', () => {
    expect(bannedKeys({ season: { bodyWeightKg: 80 } })).toEqual(['season.bodyWeightKg']);
    expect(bannedKeys({ heart_rate: 1, HeartRate: 2, kilos: 3, kg: 4 })).toEqual([
      'heart_rate',
      'HeartRate',
      'kilos',
      'kg',
    ]);
    expect(bannedKeys([{ bodyFatPercent: 1 }, { place: 'gym' }, { routeTaken: [] }])).toEqual([
      '[0].bodyFatPercent',
      '[1].place',
      '[2].routeTaken',
    ]);
    expect(bannedKeys({ sessionsAWeek: 3, dry: true, startedAt: 'x', background: 1 })).toEqual([]);
  });

  it('no body carries a weight or kilos; a percent or a heart rate only where each may go', async () => {
    const server = await sendEveryCall();
    const calls = server.calls();
    const sent = server.bodies().map((body, index) => ({ body, call: calls[index] ?? '' }));
    expect(sent.filter((each) => each.body !== undefined).length).toBeGreaterThan(0);
    for (const { body, call } of sent) expect(bannedKeys(body, allowedFor(call))).toEqual([]);
  });

  it('the percent is in PUT /v1/me/weight-share alone, and the week in a coach turn alone', async () => {
    const server = await sendEveryCall();
    const calls = server.calls();
    const carrying = (key: string) =>
      server
        .bodies()
        .map((body, index) => ({ keys: keysOf(body).map((each) => each.at), call: calls[index] }))
        .filter((each) => each.keys.includes(key))
        .map((each) => each.call);
    expect(carrying('percent')).toEqual(['PUT /v1/me/weight-share', 'PUT /v1/me/weight-share']);
    expect(carrying('week')).toEqual([
      'PUT /v1/me/activity-share/steps',
      'PUT /v1/me/activity-share/distance',
      'POST /v1/coaches/trainer/turns',
      // Chef's dinners name which week by its Monday (PRD-004 US-404): a date, never a figure.
      'POST /v1/dinners/drafts',
      // So does the week plan (PRD-004 US-401), suggested, kept and taken back.
      'POST /v1/week-plan/proposal',
      'PUT /v1/week-plan',
      'PUT /v1/week-plan',
    ]);
    expect(
      server.bodies().find((_, index) => calls[index] === 'POST /v1/dinners/drafts'),
    ).toMatchObject({ week: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect(carrying('total')).toEqual([
      'PUT /v1/me/activity-share/steps',
      'PUT /v1/me/activity-share/distance',
    ]);
    expect(
      bannedKeys({ week: { restingHeartRate: 61 } }, allowedFor('POST /v1/coaches/chef/turns')),
    ).toEqual(['week.restingHeartRate']);
    expect(bannedKeys({ percent: -2.4 }, allowedFor('PUT /v1/me/sharing'))).toEqual(['percent']);
  });

  it('no body says where the person is in a programme: a step, a hit, a skip or every rep', async () => {
    const server = await sendEveryCall();
    const calls = server.calls();
    const keys = server
      .bodies()
      .flatMap((body, index) =>
        keysOf(body).map((each) => ({ ...each, call: calls[index] ?? '' })),
      );
    expect(keys.map((each) => each.key)).toContain('extraRoundAt');
    const held = keys.filter((each) => PHONE_ONLY_KEYS.has(each.key));
    expect(held.filter(({ at, call }) => !(at === 'step' && ROOM_PROGRESS.test(call)))).toEqual([]);
    const room = keys.filter(({ call }) => ROOM_PROGRESS.test(call));
    expect(room.map(({ at }) => at)).toEqual(['state', 'step']);
  });

  it('no body names how many drinks or what one costs; the money kept goes to the goal alone', async () => {
    const server = await sendEveryCall();
    const calls = server.calls();
    const keyed = server
      .bodies()
      .map((body, index) => ({ call: calls[index], keys: keysOf(body) }));
    const named = keyed.filter((each) =>
      each.keys.some(({ key }) => /drink|cost|price|usual|perweek|kept/i.test(key)),
    );
    expect(named).toEqual([]);
    // an ingredient's amount sits inside a recipe; the money is a body's own
    const money = keyed.filter((each) => each.keys.some(({ at }) => at === 'amount'));
    expect(money.map((each) => each.call)).toEqual([
      'PUT /v1/me/goal-share',
      'PUT /v1/me/goal-share',
      // how much of a thing on the group's list: words, and no money
      `POST /v1/groups/current/dinners/${MONDAY}/list`,
    ]);
    expect(money.map((each) => each.keys.map(({ at }) => at))).toEqual([
      ['amount', 'currency'],
      ['amount', 'currency', 'start'],
      ['aisle', 'item', 'amount'],
    ]);
  });

  it('no query string the app sends names a weight, kilos, percent, place or route', async () => {
    const transport = (await sendEveryCallWithUrls()).urls;
    const names = transport.flatMap((url) => [...new URL(url).searchParams.keys()]);
    expect(names).toContain('group');
    expect(names.filter(isBanned)).toEqual([]);
  });

  it('a big night is in no body but the telling: a suggestion has dates alone (PRD-004)', async () => {
    const server = await sendEveryCall();
    const calls = server.calls();
    const bodies = server.bodies().map((body, index) => ({ body, call: calls[index] ?? '' }));
    const saying = bodies.filter(({ body }) =>
      /night_out|big_?night/i.test(JSON.stringify(body ?? '')),
    );
    expect(saying.map(({ call }) => call)).toEqual(['PUT /v1/big-nights/2027-01-23']);
    const suggested = bodies.find(({ call }) => call === 'POST /v1/week-plan/proposal');
    expect(suggested?.body).toEqual({ week: '2027-01-18', avoid: ['2027-01-22'] });
  });

  it('every route that can carry a body is run by this test', async () => {
    const calls = (await sendEveryCall()).calls();
    const routes = await everyRoute();
    expect(routes.length).toBeGreaterThan(0);
    const missing = routes
      .filter((route) => ['POST', 'PUT', 'PATCH'].includes(route.method))
      .filter((route) => !calls.some((call) => matches(route, call)))
      .map((route) => `${route.method} ${route.path} (${route.file})`);
    expect(missing).toEqual([]);
  });
});
