// The finish (PRD-002 US-204): it offers the check-in through the existing call's rules: 20
// minutes or more and the minutes it really took. The server decides the day, and whether it has
// one already; the offer is read from the finished workout alone, so it never changes under the
// person. A check-in kept is told and the workout put away with no screen to hold it.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { STARTER_WORKOUTS } from '../../book/starters/workouts';
import type { CheckIn } from '../../today/schemas';
import { CHECK_IN_COPY } from '../../today/strings';
import { finishOffer, finishSession, sendFinish, type FinishPorts } from '../finish';
import { playerReducer, startPlayer } from '../player';
import { FINISH_COPY } from '../strings';

const MIN = 60 * 1000;
/** 17 January 2027, 07:00 on the phone's own clock. */
const START = new Date(2027, 0, 17, 7, 0).getTime();

function finishedAfter(minutes: number, pausedMinutes = 0) {
  const started = startPlayer({
    itemId: 'app-bodyweight-20',
    type: 'strength',
    workout: STARTER_WORKOUTS[0]!.content,
    now: START,
  });
  const paused = playerReducer(started, { type: 'pause', now: START + MIN });
  const resumed = playerReducer(paused, { type: 'resume', now: START + MIN + pausedMinutes * MIN });
  return playerReducer(resumed, { type: 'finish', now: START + (minutes + pausedMinutes) * MIN });
}

const SESSION = { startedAt: new Date(START).toISOString(), minutes: 32, type: 'run' } as const;
const kept = (over: Partial<CheckIn> = {}) =>
  ({ date: '2027-01-17', ...SESSION, source: 'manual', ...over }) as CheckIn;

function ports(send: FinishPorts['send'], live: FinishPorts['live'] = () => true) {
  const said: string[] = [];
  const steps: string[] = [];
  const all: FinishPorts = {
    send,
    live,
    say: (words) => said.push(words),
    leave: () => steps.push('leave'),
    putAway: () => steps.push('putAway'),
  };
  return { all, said, steps };
}

describe('the finish', () => {
  it('offers the check-in with the minutes it took, pauses left out', () => {
    const offer = finishOffer(finishedAfter(32, 10));
    expect(offer).toEqual({ kind: 'offer', minutes: 32, startedAt: new Date(START).toISOString() });
    if (offer.kind !== 'offer') return;
    expect(finishSession(offer, 'run')).toEqual(SESSION);
  });

  it('sends nothing under 20 minutes, and says why', () => {
    expect(finishOffer(finishedAfter(19))).toEqual({ kind: 'short', minutes: 19 });
  });

  it('leaves the day to the server: the offer reads nothing but the finished workout', () => {
    expect(finishOffer.length).toBe(1);
    const view = readFileSync(join(__dirname, '..', 'FinishView.tsx'), 'utf8');
    expect(view).not.toMatch(/useToday\(/);
    expect(view).toContain('finishOffer(player)');
  });
});

describe('sending the finish (review: no screen to hold it)', () => {
  it('tells the person, leaves and puts the workout away once the check-in is kept', async () => {
    const { all, said, steps } = ports(() => Promise.resolve(kept()));
    expect(await sendFinish(SESSION, all)).toEqual({ ok: true });
    expect(said).toEqual([FINISH_COPY.checkedIn]);
    expect(steps).toEqual(['leave', 'putAway']);
  });

  it('says "already" when the server answers with the day’s check-in already there', async () => {
    const { all, said, steps } = ports(() => Promise.resolve(kept({ source: 'health' })));
    expect(await sendFinish(SESSION, all)).toEqual({ ok: true });
    expect(said).toEqual([CHECK_IN_COPY.already]);
    expect(steps).toEqual(['leave', 'putAway']);
  });

  it('keeps the workout on a refusal', async () => {
    const refused = new Error('not_a_season_day');
    const { all, said, steps } = ports(() => Promise.reject(refused));
    expect(await sendFinish(SESSION, all)).toEqual({ ok: false, error: refused });
    expect(said).toEqual([]);
    expect(steps).toEqual([]);
  });

  it('changes nothing on the phone once the person has signed out', async () => {
    let here = true;
    const { all, said, steps } = ports(
      () => {
        here = false;
        return Promise.resolve(kept());
      },
      () => here,
    );
    expect(await sendFinish(SESSION, all)).toEqual({ ok: true });
    expect(said).toEqual([]);
    expect(steps).toEqual([]);
  });

  it('is wired through a promise, not a per-call callback lost when the screen goes', () => {
    const view = readFileSync(join(__dirname, '..', 'FinishView.tsx'), 'utf8');
    expect(view).toContain('sendFinish(');
    expect(view).toContain('checkIn.mutateAsync');
    expect(view).not.toMatch(/checkIn\.mutate\(/);
    // The session it was sent in, and the workout it was sent for: no later one is put away.
    expect(view).toContain('live: liveNow()');
    expect(view).toContain('putAwayWorkout(player.startedAt)');
  });
});
