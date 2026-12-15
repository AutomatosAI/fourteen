// The workout player's clock (PRD-002 US-204): worked out from kept times, never counted ticks.
// Pause and resume, skip, the phone locked for five minutes in a rest, the app killed and opened
// again, and a workout that runs past midnight or is left until the next day.

import { describe, expect, it } from 'vitest';

import type { Move, Workout } from '../../book/content';
import { memoryStorage } from '../../storage/encrypted-storage';
import { clearPlayer, PLAYER_STORAGE_KEY, readPlayer, writePlayer } from '../kept';
import {
  AWAY_MOST_MS,
  currentStep,
  isStale,
  minutesTaken,
  playerReducer,
  secondsLeft,
  startPlayer,
  type Player,
  type PlayerAction,
} from '../player';
import { moveCount, nextMove, stepsOf } from '../steps';

const S = 1000;
const MIN = 60 * S;
const T0 = Date.UTC(2027, 0, 17, 7, 0);

const move = (name: string, reps: number | null, seconds: number | null, rest: number): Move => ({
  name,
  reps,
  seconds,
  rest,
  note: null,
});

/** Squats (reps) · rest 30 · plank 40 s · rest 20 · lunges (reps), once. */
const WORKOUT: Workout = {
  kind: 'workout',
  title: 'Test',
  minutes: 20,
  kit: [],
  parts: [
    {
      part: 'main',
      rounds: 1,
      moves: [
        move('Squats', 10, null, 30),
        move('Plank', null, 40, 20),
        move('Lunges', 8, null, 0),
      ],
    },
  ],
};

const start = (now = T0) =>
  startPlayer({ itemId: 'app-x', type: 'strength', workout: WORKOUT, now });
const act = (player: Player, ...actions: PlayerAction[]) => actions.reduce(playerReducer, player);
const at = (seconds: number) => T0 + seconds * S;
const nameNow = (player: Player) => {
  const step = currentStep(player);
  return step === null ? 'finished' : step.kind === 'rest' ? 'rest' : step.move.name;
};

describe('the steps', () => {
  it('walks each move with its rest after, none after the last', () => {
    const steps = stepsOf(WORKOUT);
    expect(steps.map((step) => step.kind)).toEqual(['move', 'rest', 'move', 'rest', 'move']);
    expect(moveCount(WORKOUT)).toBe(3);
    expect(nextMove(steps, 0)?.move.name).toBe('Plank');
    expect(nextMove(steps, 4)).toBeNull();
    const twice = { ...WORKOUT, parts: [{ ...WORKOUT.parts[0]!, rounds: 2 }] };
    expect(moveCount(twice)).toBe(6);
    expect(stepsOf(twice).at(-1)).toMatchObject({ kind: 'move', round: 2, number: 6 });
  });
});

describe('the player', () => {
  it('waits on a move in reps, then runs the rest and a timed move on their own', () => {
    const player = start();
    expect(nameNow(player)).toBe('Squats');
    expect(secondsLeft(player, at(500))).toBeNull();
    expect(nameNow(act(player, { type: 'tick', now: at(500) }))).toBe('Squats');
    const resting = act(player, { type: 'done', now: at(60) });
    expect(nameNow(resting)).toBe('rest');
    expect(secondsLeft(resting, at(70))).toBe(20);
    const planking = act(resting, { type: 'tick', now: at(95) });
    expect(nameNow(planking)).toBe('Plank');
    expect(planking.clock).toBe(at(90));
    expect(secondsLeft(planking, at(95))).toBe(35);
  });

  it('carries on through five minutes locked in a rest, stopping at the next move in reps', () => {
    const resting = act(start(), { type: 'done', now: at(60) });
    const back = act(resting, { type: 'tick', now: at(60 + 300) });
    expect(nameNow(back)).toBe('Lunges');
    expect(back.clock).toBeNull();
    expect(back.finishedAt).toBeNull();
  });

  it('holds the clock while paused, and leaves the pause out of the minutes', () => {
    const planking = act(start(), { type: 'done', now: at(60) }, { type: 'tick', now: at(95) });
    const paused = act(planking, { type: 'pause', now: at(100) });
    expect(secondsLeft(paused, at(400))).toBe(30);
    expect(nameNow(act(paused, { type: 'tick', now: at(400) }))).toBe('Plank');
    const resumed = act(paused, { type: 'resume', now: at(400) });
    expect(resumed.pausedMs).toBe(300 * S);
    expect(secondsLeft(resumed, at(410))).toBe(20);
    expect(nameNow(act(resumed, { type: 'tick', now: at(431) }))).toBe('rest');
    const done = act(resumed, { type: 'finish', now: at(25 * 60) });
    expect(minutesTaken(done)).toBe(20);
  });

  it('skips a step at once, and a pause that is pressed twice counts once', () => {
    const resting = act(start(), { type: 'done', now: at(60) });
    const skipped = act(resting, { type: 'skip', now: at(65) });
    expect(nameNow(skipped)).toBe('Plank');
    expect(skipped.clock).toBe(at(65));
    const twice = act(skipped, { type: 'pause', now: at(70) }, { type: 'pause', now: at(80) });
    expect(twice.pausedAt).toBe(at(70));
  });

  it('ends with its last move, or early on Finish, and then ignores everything', () => {
    const last = act(start(), { type: 'done', now: at(60) }, { type: 'tick', now: at(400) });
    const ended = act(last, { type: 'done', now: at(500) });
    expect(ended.finishedAt).toBe(at(500));
    expect(nameNow(ended)).toBe('finished');
    expect(act(ended, { type: 'skip', now: at(600) })).toBe(ended);
    const early = act(start(), { type: 'finish', now: at(30) });
    expect(early.finishedAt).toBe(at(30));
    expect(minutesTaken(early)).toBe(1);
  });
});

describe('the player kept on the phone', () => {
  it('opens again where it was after the app is killed, the clock still right', () => {
    const store = memoryStorage();
    const resting = act(start(), { type: 'done', now: at(60) });
    expect(writePlayer(store, resting)).toBe(true);
    const reopened = readPlayer(store, at(75));
    expect(reopened).toEqual(resting);
    expect(secondsLeft(reopened!, at(75))).toBe(15);
    expect(nameNow(act(reopened!, { type: 'tick', now: at(95) }))).toBe('Plank');
    expect(clearPlayer(store)).toBe(true);
    expect(store.getItem(PLAYER_STORAGE_KEY)).toBeNull();
    expect(readPlayer(store, at(100))).toBeNull();
  });

  it('reads a broken entry as none', () => {
    const store = memoryStorage();
    store.setItem(PLAYER_STORAGE_KEY, JSON.stringify({ index: 'x' }));
    expect(readPlayer(store, T0)).toBeNull();
  });

  it('runs on past midnight, and is put away when left until the next day', () => {
    const late = Date.UTC(2027, 0, 17, 23, 50);
    const store = memoryStorage();
    const player = act(startPlayer({ itemId: null, type: 'run', workout: WORKOUT, now: late }), {
      type: 'done',
      now: late + 60 * S,
    });
    writePlayer(store, player);
    const afterMidnight = late + 20 * MIN;
    expect(readPlayer(store, afterMidnight)).toEqual(player);
    const ended = act(player, { type: 'finish', now: afterMidnight });
    expect(minutesTaken(ended)).toBe(20);
    expect(isStale(player, late + 60 * S + AWAY_MOST_MS)).toBe(false);
    const nextMorning = late + 9 * 60 * MIN;
    expect(isStale(player, nextMorning)).toBe(true);
    expect(readPlayer(store, nextMorning)).toBeNull();
  });
});
