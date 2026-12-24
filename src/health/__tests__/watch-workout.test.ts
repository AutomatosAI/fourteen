// A workout done with the watch becomes one check-in (PRD-009 US-908), over a server that keeps one a
// day by docs/api.md's rule (POST /v1/check-ins): found in Apple Health as any other is, it takes the
// place of the one typed by hand, once. With reading Apple Health turned off in Settings nothing is
// read or sent, and the finish offers the check-in by hand with the minutes filled in.

import { describe, expect, it } from 'vitest';

import { createApiClient, type ApiClient } from '../../api/client';
import { fakeTransport, jsonReply, SERVER } from '../../api/__tests__/fake-transport';
import { localDateOf } from '../../lib/local-day';
import { ALWAYS_LIVE } from '../../session/generation';
import { memoryStorage } from '../../storage/encrypted-storage';
import { checkInByHand } from '../../today/api';
import type { CheckIn } from '../../today/schemas';
import { finishOffer, finishSession } from '../../workouts/finish';
import { startPlayer, type Player } from '../../workouts/player';
import { HEALTH_FIRST, isReading } from '../memory';
import { daysWithSessionOf } from '../qualify';
import { APPLE_ACTIVITY, WATCH_MARKS, workoutFromApple } from '../records';
import { syncWorkouts } from '../sync';
import type { HealthSource, Workout } from '../types';
import { fakePort, workout } from './fake-port';

const DAY = '2027-06-17';
const START = new Date(2027, 5, 17, 18, 5);
const NOW = new Date(2027, 5, 17, 20, 0).getTime();
const MINUTE = 60_000;

/** One check-in a day: the first, or one from Health in the place of one typed by hand. */
function server(saysSource = true) {
  let kept: CheckIn | null = null;
  const sent: CheckIn['source'][] = [];
  const transport = fakeTransport((call) => {
    const body = JSON.parse(String(call.body)) as Omit<CheckIn, 'date'>;
    sent.push(body.source);
    const isFirst = kept === null;
    if (kept === null || (kept.source === 'manual' && body.source === 'health')) {
      kept = { ...body, date: localDateOf(new Date(body.startedAt)) };
    }
    return jsonReply(isFirst ? 201 : 200, { checkIn: kept });
  });
  const client = createApiClient({ server: SERVER, getToken: async () => 'token', transport });
  /** The day as GET /v1/today's week has it. */
  const week = () => [
    { date: DAY, session: kept !== null, ...(saysSource ? { source: kept?.source ?? null } : {}) },
  ];
  return { client, sent, week, kept: () => kept };
}
type Server = ReturnType<typeof server>;

/** The workout as the watch saved it: 42 minutes from start to end, 38 without its pause. */
const SAVED = workoutFromApple({
  uuid: 'from-the-watch',
  startDate: START,
  endDate: new Date(START.getTime() + 42 * MINUTE),
  workoutActivityType: APPLE_ACTIVITY.strength,
  metadata: { [WATCH_MARKS.minutes]: 38, [WATCH_MARKS.type]: 'strength' },
}) as Workout;

const sync = (
  { client, week }: Readonly<{ client: ApiClient; week: Server['week'] }>,
  store = memoryStorage(),
  source: HealthSource = 'apple',
) =>
  syncWorkouts({
    port: fakePort({ workouts: [SAVED] }, 'available', source),
    store,
    client,
    nowMs: NOW,
    checkInDays: [DAY],
    daysWithSession: daysWithSessionOf(week(), source),
    live: ALWAYS_LIVE,
  });

const byHand = (client: ApiClient) =>
  checkInByHand(client, { startedAt: START.toISOString(), minutes: 40, type: 'strength' });

describe('a workout with the watch', () => {
  it('makes one check-in, however often Today is read', async () => {
    const [fake, store] = [server(), memoryStorage()];
    expect((await sync(fake, store)).counted?.checkIn.source).toBe('health');
    await sync(fake, store);
    await sync(fake, store);
    expect(fake.sent).toEqual(['health']);
    expect(fake.kept()).toMatchObject({ date: DAY, minutes: 38, source: 'health' });
  });

  it('the one typed by hand gives way to it, once', async () => {
    const [fake, store] = [server(), memoryStorage()];
    await byHand(fake.client);
    expect(fake.kept()?.source).toBe('manual');
    const { counted } = await sync(fake, store);
    expect(counted?.workoutId).toBe('from-the-watch');
    expect(fake.kept()).toMatchObject({ minutes: 38, source: 'health' });
    await sync(fake, store);
    expect(fake.sent).toEqual(['manual', 'health']);
  });

  it('typed by hand after it, that one changes nothing', async () => {
    const fake = server();
    await sync(fake);
    await byHand(fake.client);
    expect(fake.kept()).toMatchObject({ minutes: 38, source: 'health' });
  });

  it('an older server that names no source is sent none for a day with a session', async () => {
    const fake = server(false);
    await byHand(fake.client);
    await sync(fake);
    expect(fake.sent).toEqual(['manual']);
  });

  it('Health Connect sends none for a day typed by hand, as before', async () => {
    const fake = server();
    await byHand(fake.client);
    await sync(fake, memoryStorage(), 'health-connect');
    expect(fake.sent).toEqual(['manual']);
  });

  it('is found beside another app’s of the same day, and the longest goes', async () => {
    const fake = server();
    const port = fakePort({ workouts: [SAVED, workout('run', { day: 17, hour: 7 }, 25, 'run')] });
    await syncWorkouts({
      port,
      store: memoryStorage(),
      client: fake.client,
      nowMs: NOW,
      checkInDays: [DAY],
      daysWithSession: new Set(),
      live: ALWAYS_LIVE,
    });
    expect(fake.sent).toHaveLength(1);
    expect(fake.kept()?.minutes).toBe(38);
  });
});

describe('with reading Apple Health turned off in Settings', () => {
  /** The finish as the watch tells it (docs/watch-link.md `finished`): 42 minutes, 4 of them paused. */
  const finished: Player = {
    ...startPlayer({
      itemId: null,
      type: 'strength',
      workout: {
        kind: 'workout',
        title: 'Squats',
        minutes: 40,
        kit: [],
        parts: [
          {
            part: 'main',
            rounds: 1,
            moves: [{ name: 'Squats', reps: 10, seconds: null, rest: 0, note: null }],
          },
        ],
      },
      now: START.getTime(),
    }),
    pausedMs: 4 * MINUTE,
    finishedAt: START.getTime() + 42 * MINUTE,
  };

  it('nothing is read: switched off, or never asked', () => {
    const asked = { ...HEALTH_FIRST, ask: { ...HEALTH_FIRST.ask, asked: true } };
    expect(isReading(asked)).toBe(true);
    expect(isReading({ ...asked, off: true })).toBe(false);
    expect(isReading(HEALTH_FIRST)).toBe(false);
  });

  it('the check-in is offered by hand, with the watch’s minutes filled in, and reads as typed', async () => {
    const offer = finishOffer(finished);
    if (offer.kind !== 'offer') throw new Error('38 minutes is long enough to check in');
    expect(offer.minutes).toBe(38);
    const fake = server();
    await checkInByHand(fake.client, finishSession(offer, finished.type));
    expect(fake.kept()).toMatchObject({ date: DAY, minutes: 38, source: 'manual' });
  });

  it('turned on again while the day is open, the recorded one takes its place', async () => {
    const fake = server();
    await byHand(fake.client);
    await sync(fake);
    expect(fake.sent).toEqual(['manual', 'health']);
    expect(fake.kept()?.source).toBe('health');
  });
});
