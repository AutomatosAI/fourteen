// What leaves the phone (PRD 6.12, US-109, D11): every request body the app can send, walked key by
// key, carries no weight, kilos, percent, place, route or heart rate. Each call is run over a fake
// server that refuses everything (the body is sent all the same), and every POST, PUT and PATCH in
// every src/**/routes.ts table must be run here: a new route that can carry a body fails this test
// until its call is added below, so part 2's calls are held by it too.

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
import { STARTER_RECIPES } from '../../book/starters/recipes';
import { STARTER_WORKOUTS } from '../../book/starters/workouts';
import { swapChallenge } from '../../challenge/api';
import { setCheer } from '../../cheers/api';
import { postChatMessage } from '../../chat/api';
import { postChatPhoto } from '../../chat/photo-api';
import { putCheckInPhoto, uploadPhoto } from '../../photos/api';
import { preparedForTest } from '../../photos/__tests__/prepared';
import { setPlan } from '../../plans/api';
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
import { JANUARY_2027 } from '../../group/season';
import { saveName } from '../../onboarding/name';
import { pressPint } from '../../pint/api';
import { fakeServer } from '../../onboarding/__tests__/fake-server';
import { saveTargets } from '../../targets/targets';
import { answerDry, checkInByHand, checkInFromHealth, takeBackCheckIn } from '../../today/api';
import type { ApiClient } from '../client';
import { block, unblock } from '../../blocks/api';
import { deleteAll } from '../../erase/api';
import { leaveGroup, removeMember } from '../../leaving/api';
import { registerPushToken, saveNotifications, unregisterPushToken } from '../../push/api';
import { sendReport } from '../../reports/api';
import { saveSharing } from '../../sharing/api';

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

function bannedKeys(body: unknown): readonly string[] {
  return keysOf(body)
    .filter((each) => isBanned(each.key))
    .map((each) => each.at);
}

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
    checkInFromHealth(client, {
      startedAt: '2027-01-17T07:30:00.000Z',
      minutes: 600,
      type: 'strength',
    }),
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
    }),
  (client) => saveSharing(client, { checkIns: false, dryDays: true, tellOnCheckIn: false }),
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
  (client) => keepInBook(client, STARTER_WORKOUTS[0]!.content, 'trainer'),
  (client) => keepInBook(client, STARTER_RECIPES[0]!.content, 'app'),
  (client) => shareWithGroup(client, 'b-1'),
  (client) => copyToMine(client, 'b-1'),
  (client) => swapChallenge(client),
  (client) => setCheer(client, 'e-1', true),
  (client) => setPlan(client, '2027-01-18', { part: 'evening', type: 'run' }),
  (client) =>
    sendReport(client, {
      target: { kind: 'book', itemId: 'b-1' },
      reason: 'inaccurate',
      note: 'That is not safe.',
    }),
];

async function sendEveryCall() {
  const server = fakeServer({});
  for (const call of CALLS) await call(server.client).catch(() => undefined);
  return server;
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

  it('no body the app sends carries a weight, kilos, percent, place, route or heart rate', async () => {
    const server = await sendEveryCall();
    const sent = server.bodies().filter((body) => body !== undefined);
    expect(sent.length).toBeGreaterThan(0);
    for (const body of sent) expect(bannedKeys(body)).toEqual([]);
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
