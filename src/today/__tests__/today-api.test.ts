// The season's-days calls (docs/api.md): each sends what the contract says, reads its answer with
// zod, refuses a shape the contract does not name, and a refusal has words of its own.

import { describe, expect, it } from 'vitest';

import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { answerDry, checkInByHand, readToday, takeBackCheckIn } from '../api';
import { checkInRefusalWords, dryRefusalWords, isUnreachable } from '../refusals';
import { CheckInAnswerSchema, DryDayAnswerSchema, TodaySchema } from '../schemas';
import { CHECK_IN_COPY, DRY_COPY } from '../strings';
import { todayBody } from './fixtures';

const CHECK_IN = {
  date: '2027-01-17',
  startedAt: '2027-01-17T06:45:00.000Z',
  minutes: 45,
  type: 'run',
  source: 'manual',
};

describe('GET /v1/today', () => {
  it('reads the server’s answer as it stands', async () => {
    const server = fakeServer({ 'GET /v1/today': { status: 200, body: todayBody() } });
    const today = await readToday(server.client);
    expect(today.week?.score).toBe(10);
    expect(today.dry.streak).toEqual({ days: 2, state: 'running' });
    expect(server.calls()).toEqual(['GET /v1/today']);
  });

  it('reads the season before it starts: no week, no question today', () => {
    const before = todayBody({ season: { state: 'before' }, week: null, dry: { today: null } });
    expect(TodaySchema.safeParse(before).success).toBe(true);
  });

  it('refuses a state, a day’s answer or a streak word the contract does not name', () => {
    const odd = [
      todayBody({ season: { state: 'paused' as never } }),
      todayBody({ dry: { streak: { days: 2, state: 'broken' as never } } }),
      todayBody({
        dry: { today: { date: '2027-01-17', answer: 'maybe' as never, answeredAt: null } },
      }),
      todayBody({ group: { people: 21 } }),
      todayBody({ group: { sessions: { done: -1, target: 65 } } }),
      { ...todayBody(), dry: undefined },
      { ...todayBody(), date: '17/01/2027' },
    ];
    for (const body of odd) expect(TodaySchema.safeParse(body).success).toBe(false);
    const week = todayBody();
    const badDay = {
      ...week,
      week: { ...week.week, days: [{ date: '2027-01-17', dry: 'skipped', session: false }] },
    };
    expect(TodaySchema.safeParse(badDay).success).toBe(false);
  });

  it('a refused answer is an error of its kind, never a Today', async () => {
    const server = fakeServer({ 'GET /v1/today': { status: 200, body: { date: '2027-01-17' } } });
    await expect(readToday(server.client)).rejects.toMatchObject({ kind: 'invalid_response' });
  });
});

describe('PUT /v1/dry-days/{date}', () => {
  it('sends the answer, and only the answer, for the day in the path', async () => {
    const kept = { date: '2027-01-17', answer: 'dry', answeredAt: '2027-01-17T21:34:00.000Z' };
    const server = fakeServer({ 'PUT /v1/dry-days/2027-01-17': { status: 200, body: kept } });
    expect(await answerDry(server.client, '2027-01-17', 'dry')).toEqual(kept);
    expect(server.bodies()).toEqual([{ answer: 'dry' }]);
    expect(DryDayAnswerSchema.safeParse({ ...kept, answer: 'yes' }).success).toBe(false);
  });

  it('says a refusal plainly: closed, not doing them, not in the season', async () => {
    const day = 'Thursday 14 January';
    const cases: [string, string][] = [
      ['day_closed', DRY_COPY.closed(day)],
      ['not_doing_dry', DRY_COPY.notDoing],
      ['not_in_season', DRY_COPY.notInSeason],
    ];
    for (const [code, words] of cases) {
      const server = fakeServer({ 'PUT /v1/dry-days/2027-01-14': refused(409, code) });
      const error = await answerDry(server.client, '2027-01-14', 'drink').catch((e: unknown) => e);
      expect(dryRefusalWords(error, day)).toBe(words);
      expect(isUnreachable(error)).toBe(false);
    }
    expect(dryRefusalWords(new Error('odd'), day)).toBe(DRY_COPY.failed);
  });
});

describe('POST /v1/check-ins and DELETE /v1/check-ins/{date}', () => {
  it('sends the start, the minutes, the type and source "manual", and no day', async () => {
    const server = fakeServer({
      'POST /v1/check-ins': { status: 201, body: { checkIn: CHECK_IN } },
    });
    const kept = await checkInByHand(server.client, {
      startedAt: CHECK_IN.startedAt,
      minutes: 45,
      type: 'run',
    });
    expect(kept.source).toBe('manual');
    expect(server.bodies()).toEqual([
      { startedAt: CHECK_IN.startedAt, minutes: 45, type: 'run', source: 'manual' },
    ]);
  });

  it('refuses a type or a source the contract does not name', () => {
    expect(CheckInAnswerSchema.safeParse({ checkIn: { ...CHECK_IN, type: 'dance' } }).success).toBe(
      false,
    );
    expect(
      CheckInAnswerSchema.safeParse({ checkIn: { ...CHECK_IN, source: 'watch' } }).success,
    ).toBe(false);
  });

  it('says why the server would not take one, the unfinished session too', async () => {
    const cases: [string, string][] = [
      ['session_not_finished', CHECK_IN_COPY.notFinished],
      ['day_closed', CHECK_IN_COPY.dayClosed],
      ['not_in_season', CHECK_IN_COPY.notInSeason],
    ];
    for (const [code, words] of cases) {
      const server = fakeServer({ 'POST /v1/check-ins': refused(409, code) });
      const error = await checkInByHand(server.client, {
        startedAt: CHECK_IN.startedAt,
        minutes: 45,
        type: 'run',
      }).catch((e: unknown) => e);
      expect(checkInRefusalWords(error)).toBe(words);
    }
    expect(CHECK_IN_COPY.notFinished).toBe('That session hasn’t finished yet.');
  });

  it('takes back the day’s check-in by its date', async () => {
    const server = fakeServer({ 'DELETE /v1/check-ins/2027-01-17': { status: 204 } });
    await takeBackCheckIn(server.client, '2027-01-17');
    expect(server.calls()).toEqual(['DELETE /v1/check-ins/2027-01-17']);
    expect(server.bodies()).toEqual([undefined]);
  });
});
