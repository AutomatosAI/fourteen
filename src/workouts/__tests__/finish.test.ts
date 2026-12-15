// The finish (PRD-002 US-204): it offers the check-in through the existing call's rules: 20
// minutes or more, one a day, a day that takes one, the minutes it really took.

import { describe, expect, it } from 'vitest';

import { localDateOf } from '../../lib/local-day';
import { today } from '../../today/__tests__/fixtures';
import { STARTER_WORKOUTS } from '../../book/starters/workouts';
import { finishOffer, finishSession } from '../finish';
import { playerReducer, startPlayer } from '../player';

const MIN = 60 * 1000;
/** 17 January 2027, 07:00 on the phone's own clock. */
const START = new Date(2027, 0, 17, 7, 0).getTime();
const DAY = localDateOf(new Date(START));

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

const openWeek = (session: boolean) =>
  today({
    checkInDays: [DAY],
    week: { ...today().week!, days: [{ date: DAY, dry: 'open', session }] },
  });

describe('the finish', () => {
  it('offers the check-in with the minutes it took, pauses left out', () => {
    const offer = finishOffer(finishedAfter(32, 10), openWeek(false));
    expect(offer).toEqual({ kind: 'offer', minutes: 32, startedAt: new Date(START).toISOString() });
    if (offer.kind !== 'offer') return;
    expect(finishSession(offer, 'run')).toEqual({
      startedAt: new Date(START).toISOString(),
      minutes: 32,
      type: 'run',
    });
  });

  it('says why it sends nothing: short, a day that takes none, one there already', () => {
    expect(finishOffer(finishedAfter(19), openWeek(false))).toEqual({ kind: 'short', minutes: 19 });
    expect(finishOffer(finishedAfter(25), today({ checkInDays: [] }))).toEqual({
      kind: 'notADay',
      minutes: 25,
    });
    expect(finishOffer(finishedAfter(25), openWeek(true))).toEqual({
      kind: 'already',
      minutes: 25,
    });
  });

  it('offers it anyway with Today unread: the server has the last word', () => {
    expect(finishOffer(finishedAfter(25), undefined).kind).toBe('offer');
  });
});
