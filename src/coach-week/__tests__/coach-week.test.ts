// "Let coaches see my week" (US-305): the four figures worked out from what the phone already reads,
// with the seven-day means Me's cards use, each null when the phone does not read that kind (a kind
// turned off drops its figure from the next turn); strict and in range, with no field a weight could
// go in; only Auto, Trainer, Physio and Sleep get it; a turn with the switch off is byte for byte
// what it was; Health that is slow or fails never holds a message up; a 403 asks for the wording.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../../api/client';
import { ApiError } from '../../api/errors';
import { fakeTransport, reply, SERVER } from '../../api/__tests__/fake-transport';
import { sendTurn } from '../../coaches/api';
import { refusalOf } from '../../coaches/refusals';
import { AI_COMPANIES } from '../../consent/strings';
import { fakePort, workout } from '../../health/__tests__/fake-port';
import { logger } from '../../lib/logger';
import { advanceGeneration, ALWAYS_LIVE, liveNow } from '../../session/generation';
import { readWeek, withinLimit, type WeekContext, type WeekKinds } from '../read-week';
import { COACH_WEEK_COPY } from '../strings';
import { CoachWeekSchema, sessionsOf, takesWeek, weekOf, weekOffered } from '../week';
import { runByLine, weekLines } from '../words';

const TODAY = '2027-01-17';
const NOW = new Date(2027, 0, 17, 20, 0).getTime();
const ALL: WeekKinds = { workouts: true, sleep: true, restingHeart: true, steps: true };
const days = (from: number, to: number, value: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({
    day: `2027-01-${String(from + i).padStart(2, '0')}`,
    value,
  }));
const night = (day: number, hours: number) => ({
  from: new Date(2027, 0, day - 1, 23, 0),
  to: new Date(new Date(2027, 0, day - 1, 23, 0).getTime() + hours * 3_600_000),
});

const held = () =>
  fakePort({
    workouts: [
      workout('w-1', { day: 12, hour: 7 }, 45, 'run'),
      workout('w-2', { day: 14, hour: 18 }, 60),
      workout('w-3', { day: 15, hour: 18 }, 10),
      workout('w-old', { day: 5, hour: 7 }, 45),
    ],
    steps: days(11, 17, 8200),
    restingHeart: days(11, 17, 61),
    sleep: [11, 12, 13, 14, 15, 16, 17].map((day) => night(day, 7)),
  });

const ctx = (over: Partial<WeekContext> = {}): WeekContext => ({
  port: held(),
  kinds: ALL,
  today: TODAY,
  nowMs: NOW,
  live: ALWAYS_LIVE,
  ...over,
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the week, worked out on the phone', () => {
  it('sends the last seven days: sessions as check-ins count them, and the cards’ means', async () => {
    expect(await readWeek(ctx())).toEqual({
      sessions: { count: 2, minutes: 105 },
      sleepMinutes: 420,
      restingHeartRate: 61,
      steps: 8200,
    });
  });

  it('a kind the phone does not read, or the store does not allow, is null', async () => {
    const week = await readWeek(ctx({ kinds: { ...ALL, sleep: false } }));
    expect(week?.sleepMinutes).toBeNull();
    const port = held();
    port.allowed.delete('restingHeart');
    expect((await readWeek(ctx({ port })))?.restingHeartRate).toBeNull();
  });

  it('nothing at all when the phone reads none of it, or the person left while it read', async () => {
    const none = { workouts: false, sleep: false, restingHeart: false, steps: false };
    expect(await readWeek(ctx({ kinds: none }))).toBeNull();
    const live = liveNow();
    advanceGeneration();
    expect(await readWeek(ctx({ live }))).toBeNull();
  });

  it('asks Health for nothing new', async () => {
    const port = held();
    await readWeek(ctx({ port }));
    expect(port.prompts).toEqual([]);
    expect(port.kindPrompts).toEqual([]);
  });

  it('a store that fails gives null for that kind, logged by its class only', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const port = { ...held(), restingHeart: async () => Promise.reject(new RangeError('61')) };
    expect((await readWeek(ctx({ port })))?.restingHeartRate).toBeNull();
    expect(warn).toHaveBeenCalledWith('[coach-week] could not read from Health', 'RangeError');
  });

  it('a mean needs as many days as the cards ask for', () => {
    const read = { workouts: null, sleepHours: null, restingHeart: days(15, 17, 60), steps: null };
    expect(weekOf(read, TODAY, NOW)).toBeNull();
  });

  it('caps sessions as the contract does', () => {
    const many = Array.from({ length: 60 }, (_, i) => workout(`w-${i}`, { day: 16, hour: 1 }, 120));
    expect(sessionsOf(many, NOW)).toEqual({ count: 50, minutes: 5000 });
  });
});

describe('the shape', () => {
  it('is strict, whole numbers in range, and never all null: no room for a weight', () => {
    const ok = { sessions: null, sleepMinutes: 400, restingHeartRate: 61, steps: 8200 };
    expect(CoachWeekSchema.safeParse(ok).success).toBe(true);
    expect(CoachWeekSchema.safeParse({ ...ok, weight: 80 }).success).toBe(false);
    expect(CoachWeekSchema.safeParse({ ...ok, restingHeartRate: 61.5 }).success).toBe(false);
    expect(CoachWeekSchema.safeParse({ ...ok, restingHeartRate: 300 }).success).toBe(false);
    const nothing = { sessions: null, sleepMinutes: null, restingHeartRate: null, steps: null };
    expect(CoachWeekSchema.safeParse(nothing).success).toBe(false);
  });

  it('goes to Auto, Trainer, Physio and Sleep only', () => {
    expect(['auto', 'trainer', 'physio', 'sleep'].every(takesWeek)).toBe(true);
    expect(takesWeek('chef')).toBe(false);
    expect(takesWeek('group')).toBe(false);
  });

  it('is listed by name before it goes, with what is not read said plainly', () => {
    const lines = weekLines({
      sessions: { count: 4, minutes: 190 },
      sleepMinutes: 400,
      restingHeartRate: 61,
      steps: 8200,
    });
    expect(lines).toEqual([
      'Sessions: 4 in the last 7 days, 190 minutes in all',
      'Hours asleep: 6.7 a night, on average',
      'Resting heart rate: 61, on average',
      'Steps: 8,200 a day, on average',
    ]);
    expect(weekLines(null)[1]).toBe(COACH_WEEK_COPY.notRead('Hours asleep'));
  });

  it('says beside the switch who runs the coaches and on whose models', () => {
    const runBy = 'The coaches are AI, run by Automatos AI';
    expect(runByLine(['A', 'B'])).toBe(`${runBy} on models from A and B.`);
    expect(runByLine([])).toBe(`${runBy}.`);
    for (const company of AI_COMPANIES) expect(runByLine()).toContain(company);
    const sheet = readFileSync(path.resolve(__dirname, '../WeekSheet.tsx'), 'utf8');
    expect(sheet).toContain('<Text level={LINE_LEVEL}>{runByLine()}</Text>');
  });
});

describe('the turn', () => {
  function client() {
    const transport = fakeTransport(() => reply(200));
    return {
      transport,
      client: createApiClient({ server: SERVER, getToken: async () => 't', transport }),
    };
  }

  it('with the switch off is byte for byte what it was', async () => {
    const { transport, client: api } = client();
    await sendTurn(api, 'trainer', 'Legs are heavy today.').catch(() => undefined);
    await sendTurn(api, 'chef', 'Is this good?', undefined, 'p-1').catch(() => undefined);
    expect(transport.calls.map((call) => call.body)).toEqual([
      JSON.stringify({ text: 'Legs are heavy today.' }),
      JSON.stringify({ text: 'Is this good?', photoId: 'p-1' }),
    ]);
  });

  it('with it on carries the week, and nothing else new', async () => {
    const { transport, client: api } = client();
    const week = {
      sessions: { count: 4, minutes: 190 },
      sleepMinutes: 400,
      restingHeartRate: 61,
      steps: 8200,
    };
    await sendTurn(api, 'trainer', 'Legs are heavy.', undefined, undefined, week).catch(
      () => undefined,
    );
    expect(JSON.parse(String(transport.calls[0]?.body))).toEqual({ text: 'Legs are heavy.', week });
  });

  it('never waits long on Health: after the limit the message goes without the week', async () => {
    vi.useFakeTimers();
    const slow = new Promise<number>(() => undefined);
    const raced = withinLimit(slow, 1500, null);
    await vi.advanceTimersByTimeAsync(1500);
    expect(await raced).toBeNull();
    expect(await withinLimit(Promise.reject(new Error('x')), 1500, null)).toBeNull();
    expect(await withinLimit(Promise.resolve(3), 1500, null)).toBe(3);
  });

  it('a 403 health_consent_required says the switch is off, and offers no Try again', () => {
    const error = new ApiError('forbidden', { status: 403, code: 'health_consent_required' });
    expect(refusalOf(error, 'Trainer')).toEqual({
      words: COACH_WEEK_COPY.consentNeeded,
      tryAgain: false,
    });
  });

  it('is offered from Apple Health only: on Android no switch, no bar and no week on a turn', () => {
    expect(weekOffered('apple')).toBe(true);
    expect(weekOffered('health-connect')).toBe(false);
    const read = (file: string) => readFileSync(path.resolve(__dirname, '..', file), 'utf8');
    expect(read('CoachWeekRow.tsx')).toContain('if (!weekOffered(port.source)) return null;');
    expect(read('WeekBar.tsx')).toContain('if (!weekOffered(port.source) || !takesWeek(coach))');
    expect(read('use-coach-week.ts')).toContain(
      'if (!weekOffered(healthPort.source)) return undefined;',
    );
  });

  it('the thread draws the bar, the turn reads the week by the coach’s name, Settings has the switch', () => {
    const read = (file: string) => readFileSync(path.resolve(__dirname, '../..', file), 'utf8');
    expect(read('coaches/ThreadScreen.tsx')).toContain('<WeekBar coach={coach} />');
    const thread = read('coaches/use-thread.ts');
    expect(thread).toContain('await weekForTurn(coach)');
    expect(thread).toContain('weekRefused(error)');
    expect(read('coach-week/use-coach-week.ts')).toContain(
      'if (!takesWeek(coach) || !coachWeekEntry.get().on) return undefined;',
    );
    expect(read('health/HealthSection.tsx')).toContain('<CoachWeekRow />');
    expect(read('pint/api.ts')).not.toContain('coach-week');
    expect(read('coach-week/memory.ts')).toContain(
      'WEEK_OFF: CoachWeekSwitch = Object.freeze({ on: false })',
    );
  });
});
