// What the room is told, and when: the move by number, on a change, once a second, only the latest.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import examples from '../../../server/contract/together.json';
import { ApiError } from '../../api/errors';
import { WorkoutSchema } from '../../book/content';
import { playerReducer, startPlayer, type Player, type PlayerAction } from '../../workouts/player';
import { moveCount } from '../../workouts/steps';
import { newLink, type RoomLink } from '../link';
import { isEnd, progressOf, roomsPlayer, toTell } from '../progress';
import type { Progress } from '../schemas';
import { createProgressSender } from '../sender';

const workout = WorkoutSchema.parse(examples.rooms.waiting.content);
const T = 1_000_000;
const start = () => startPlayer({ itemId: null, type: 'strength', workout, now: T });
const act = (player: Player, ...actions: PlayerAction[]) => actions.reduce(playerReducer, player);
const skip = (player: Player) => act(player, { type: 'skip', now: T, step: player.index });

describe('how far the person is', () => {
  it('is the move they are on, rounds counted; a rest belongs to the move before it', () => {
    const first = start();
    expect(progressOf(first)).toEqual({ state: 'going', step: 1 });
    const second = skip(first);
    const rest = skip(second);
    expect(progressOf(second)).toEqual({ state: 'going', step: 2 });
    expect(progressOf(rest)).toEqual({ state: 'going', step: 2 });
    expect(progressOf(act(rest, { type: 'pause', now: T }))).toEqual({ state: 'paused', step: 2 });
  });

  it('is done at the end, with every move, and stopped when ended before it', () => {
    let player = start();
    while (player.finishedAt === null) player = skip(player);
    expect(progressOf(player)).toEqual({ state: 'done', step: moveCount(workout) });
    expect(moveCount(workout)).toBe(examples.rooms.waiting.people[0]?.steps);
    const early = act(skip(start()), { type: 'finish', now: T });
    expect(progressOf(early)).toEqual({ state: 'stopped', step: 2 });
  });

  it('carries nothing of the workout but a state and a number', () => {
    expect(Object.keys(progressOf(skip(start())))).toEqual(['state', 'step']);
  });
});

describe('what a room is told', () => {
  const link: RoomLink = {
    ...newLink({ roomId: 'r', groupId: 'g', replaces: null, mine: null }, T),
    startedAt: T,
  };

  it('is nothing before the room’s player began, or once its end is in', () => {
    expect(toTell(null, start())).toBeNull();
    expect(toTell({ ...link, startedAt: null }, start())).toBeNull();
    expect(toTell({ ...link, closed: true }, start())).toBeNull();
  });

  it('is told from the watch, when the room’s workout is there, until it is on neither', () => {
    const last = { ...link, last: { state: 'going' as const, step: 1 } };
    const onWatch = skip(start());
    const another = startPlayer({ itemId: null, type: 'run', workout, now: T + 5 });
    expect(toTell(last, roomsPlayer(last, null, onWatch))).toEqual({ state: 'going', step: 2 });
    expect(toTell(last, roomsPlayer(last, another, onWatch))).toEqual({ state: 'going', step: 2 });
    expect(roomsPlayer(last, onWatch, another)).toBe(onWatch);
    expect(toTell(last, roomsPlayer(last, null, another))).toEqual({ state: 'stopped', step: 1 });
    expect(toTell(last, roomsPlayer(last, null, null))).toEqual({ state: 'stopped', step: 1 });
    expect(roomsPlayer(null, null, onWatch)).toBeNull();
  });

  it('is stopped where it was once the player is put away or replaced', () => {
    const last = { ...link, last: { state: 'going' as const, step: 4 } };
    expect(toTell(last, null)).toEqual({ state: 'stopped', step: 4 });
    expect(toTell(last, { ...start(), startedAt: T + 1 })).toEqual({ state: 'stopped', step: 4 });
  });

  it('stays done once it was, after the check-in put the workout away', () => {
    const done = { ...link, last: { state: 'done' as const, step: 12 } };
    expect(toTell(done, null)).toEqual({ state: 'done', step: 12 });
  });
});

describe('sending it', () => {
  beforeEach(() => vi.useFakeTimers({ now: T }));
  afterEach(() => vi.useRealTimers());

  function rig() {
    const sent: (Progress & { at: number })[] = [];
    const delivered: Progress[] = [];
    let failing: unknown = null;
    const gone = vi.fn();
    const sender = createProgressSender({
      send: (progress) => {
        sent.push({ ...progress, at: Date.now() - T });
        return failing === null ? Promise.resolve() : Promise.reject(failing);
      },
      now: () => Date.now(),
      wait: (ms, run) => void setTimeout(run, ms),
      delivered: (progress) => delivered.push(progress),
      gone,
    });
    const fail = (error: unknown) => {
      failing = error;
    };
    return { sender, sent, delivered, gone, fail };
  }
  const going = (step: number): Progress => ({ state: 'going', step });
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it('sends on a change and nothing in between', async () => {
    const { sender, sent } = rig();
    sender.offer(going(1));
    await pass(5_000);
    sender.offer(going(1));
    await pass(60_000);
    expect(sent).toEqual([{ state: 'going', step: 1, at: 0 }]);
  });

  it('sends at most once a second, and only the latest', async () => {
    const { sender, sent } = rig();
    sender.offer(going(1));
    await pass(100);
    sender.offer(going(2));
    sender.offer(going(3));
    await pass(2_000);
    expect(sent).toEqual([
      { state: 'going', step: 1, at: 0 },
      { state: 'going', step: 3, at: 1_000 },
    ]);
  });

  it('catches up after no signal with where the person is by then', async () => {
    const { sender, sent, delivered, fail } = rig();
    fail(new ApiError('network'));
    sender.offer(going(1));
    await pass(1_000);
    sender.offer(going(5));
    await pass(30_000);
    fail(null);
    await pass(6_000);
    expect(delivered).toEqual([going(5)]);
    expect(sent.at(-1)).toMatchObject(going(5));
    expect(sent.length).toBeLessThan(10);
  });

  it('waits out a limit', async () => {
    const { sender, sent, fail } = rig();
    fail(new ApiError('limit', { status: 429, retryAt: T + 3_000 }));
    sender.offer(going(1));
    await pass(10);
    fail(null);
    await pass(5_000);
    expect(sent.map((each) => each.at)).toEqual([0, 3_000]);
  });

  it('keeps an end: nothing after it replaces it', async () => {
    const { sender, delivered } = rig();
    sender.offer({ state: 'done', step: 12 });
    sender.offer({ state: 'stopped', step: 0 });
    await pass(5_000);
    expect(delivered).toEqual([{ state: 'done', step: 12 }]);
    expect(isEnd({ state: 'paused', step: 1 })).toBe(false);
  });

  it('stops for good when the room is gone', async () => {
    const { sender, sent, gone, fail } = rig();
    fail(new ApiError('not_found', { status: 404, code: 'not_found' }));
    sender.offer(going(1));
    await pass(60_000);
    sender.offer(going(2));
    await pass(60_000);
    expect(sent).toHaveLength(1);
    expect(gone).toHaveBeenCalledOnce();
  });
});
