// The workout player's clock (PRD-002 US-204): worked out from kept times, never counted ticks.
// Pause and resume, skip, the phone locked for five minutes in a rest, the app killed and opened
// again, and a workout that runs past midnight or is left until the next day.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
  shareLeft,
  startAsk,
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
    const resting = act(player, { type: 'done', now: at(60), step: 0 });
    expect(nameNow(resting)).toBe('rest');
    expect(secondsLeft(resting, at(70))).toBe(20);
    const planking = act(resting, { type: 'tick', now: at(95) });
    expect(nameNow(planking)).toBe('Plank');
    expect(planking.clock).toBe(at(90));
    expect(secondsLeft(planking, at(95))).toBe(35);
  });

  it('carries on through five minutes locked in a rest, stopping at the next move in reps', () => {
    const resting = act(start(), { type: 'done', now: at(60), step: 0 });
    const back = act(resting, { type: 'tick', now: at(60 + 300) });
    expect(nameNow(back)).toBe('Lunges');
    expect(back.clock).toBeNull();
    expect(back.finishedAt).toBeNull();
  });

  it('says how much of the running clock is left, held while paused, none for a move in reps', () => {
    expect(shareLeft(start(), at(5))).toBeNull();
    const resting = act(start(), { type: 'done', now: at(60), step: 0 });
    expect(shareLeft(resting, at(60))).toBe(1);
    expect(shareLeft(resting, at(75))).toBe(0.5);
    expect(shareLeft(resting, at(500))).toBe(0);
    const paused = act(resting, { type: 'pause', now: at(75) });
    expect(shareLeft(paused, at(500))).toBe(0.5);
  });

  it('holds the clock while paused, and leaves the pause out of the minutes', () => {
    const planking = act(
      start(),
      { type: 'done', now: at(60), step: 0 },
      { type: 'tick', now: at(95) },
    );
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
    const resting = act(start(), { type: 'done', now: at(60), step: 0 });
    const skipped = act(resting, { type: 'skip', now: at(65), step: 1 });
    expect(nameNow(skipped)).toBe('Plank');
    expect(skipped.clock).toBe(at(65));
    const twice = act(skipped, { type: 'pause', now: at(70) }, { type: 'pause', now: at(80) });
    expect(twice.pausedAt).toBe(at(70));
  });

  it('ends with its last move, or early on Finish, and then ignores everything', () => {
    const last = act(
      start(),
      { type: 'done', now: at(60), step: 0 },
      { type: 'tick', now: at(400) },
    );
    const ended = act(last, { type: 'done', now: at(500), step: 4 });
    expect(ended.finishedAt).toBe(at(500));
    expect(nameNow(ended)).toBe('finished');
    expect(act(ended, { type: 'skip', now: at(600), step: 4 })).toBe(ended);
    const early = act(start(), { type: 'finish', now: at(30) });
    expect(early.finishedAt).toBe(at(30));
    expect(minutesTaken(early)).toBe(1);
  });
});

describe('the player kept on the phone', () => {
  it('opens again where it was after the app is killed, the clock still right', () => {
    const store = memoryStorage();
    const resting = act(start(), { type: 'done', now: at(60), step: 0 });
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
      step: 0,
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

describe('two quick taps (review: Done or Skip drawn for a step already left)', () => {
  it('moves one step for two taps drawn on the same step', () => {
    const once = act(start(), { type: 'done', now: at(60), step: 0 });
    const twice = act(once, { type: 'done', now: at(60.2), step: 0 });
    expect(twice).toBe(once);
    expect(nameNow(twice)).toBe('rest');
    expect(act(once, { type: 'skip', now: at(61), step: 0 })).toBe(once);
    expect(nameNow(act(once, { type: 'skip', now: at(61), step: 1 }))).toBe('Plank');
  });
});

describe('the minutes sent (review: never an end in the future)', () => {
  it('rounds down, so the start and the minutes never end after the finish', () => {
    const ended = act(start(), { type: 'finish', now: T0 + 20 * MIN + 36 * S });
    expect(minutesTaken(ended)).toBe(20);
    expect(T0 + minutesTaken(ended) * MIN).toBeLessThanOrEqual(ended.finishedAt!);
    expect(minutesTaken(act(start(), { type: 'finish', now: at(119) }))).toBe(1);
  });
});

describe('how long a workout is kept (review)', () => {
  const local = (day: number, hour: number, minute = 0) =>
    new Date(2027, 0, day, hour, minute).getTime();
  const begun = (now: number) => startPlayer({ itemId: null, type: 'run', workout: WORKOUT, now });

  it('keeps a finished one not yet checked in past three hours, while its day can be checked in', () => {
    const finished = act(begun(local(17, 7)), { type: 'finish', now: local(17, 7, 30) });
    expect(isStale(finished, local(17, 7, 30) + AWAY_MOST_MS + MIN)).toBe(false);
    expect(isStale(finished, local(18, 23, 59))).toBe(false);
    expect(isStale(finished, local(19, 0, 1))).toBe(true);
    const store = memoryStorage();
    writePlayer(store, finished);
    expect(readPlayer(store, local(17, 22))).toEqual(finished);
  });

  it('keeps a paused one for the rest of its day, not the next', () => {
    const paused = act(begun(local(17, 7)), { type: 'pause', now: local(17, 7, 10) });
    expect(isStale(paused, local(17, 23, 59))).toBe(false);
    expect(isStale(paused, local(18, 0, 1))).toBe(true);
  });

  it('still puts away a running one left alone for three hours', () => {
    const running = begun(local(17, 7));
    expect(isStale(running, local(17, 7) + AWAY_MOST_MS - S)).toBe(false);
    expect(isStale(running, local(17, 7) + AWAY_MOST_MS + S)).toBe(true);
  });
});

describe('starting with another under way (review: ask first)', () => {
  it('starts at once with none under way, and asks with one running, paused or finished', () => {
    expect(startAsk(null)).toBeNull();
    expect(startAsk(start())).toEqual({ title: 'Test', finished: false });
    expect(startAsk(act(start(), { type: 'pause', now: at(10) }))).toEqual({
      title: 'Test',
      finished: false,
    });
    expect(startAsk(act(start(), { type: 'finish', now: at(30) }))).toEqual({
      title: 'Test',
      finished: true,
    });
  });

  it('is asked by both Start buttons, never a start that skips it', () => {
    const read = (path: string) => readFileSync(join(__dirname, '..', '..', path), 'utf8');
    for (const screen of ['book/ItemScreen.tsx', 'book/AskScreen.tsx']) {
      expect(read(screen)).toContain('<StartWorkout');
      expect(read(screen)).not.toContain('startWorkout(');
    }
    expect(read('workouts/StartWorkout.tsx')).toContain('startAsk(current)');
  });
});
