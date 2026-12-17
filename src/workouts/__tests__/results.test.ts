// What a finished workout came to (PRD-004 US-412): a hit is its last step reached with no move
// skipped; each main move knows whether every round was done; a workout kept by an older app reads.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LEGS, PUSH } from '../../programmes/__tests__/fixtures';
import { memoryStorage } from '../../storage/encrypted-storage';
import { PLAYER_STORAGE_KEY, readPlayer, writePlayer } from '../kept';
import { playerReducer, startPlayer, type Player } from '../player';
import { isHit, moveResults } from '../results';
import { stepsOf } from '../steps';

const T0 = Date.UTC(2026, 11, 17, 7, 0);
const PROGRAMME_SESSION = { id: 'p-1', session: 0, weeks: 4 };
const start = (workout = PUSH) =>
  startPlayer({ itemId: null, type: 'strength', workout, now: T0, programme: PROGRAMME_SESSION });

/** Every step by its button: Done on reps, the clock on a rest or a timed move, Skip where named. */
function walk(player: Player, skips: readonly number[] = []): Player {
  return stepsOf(player.workout).reduce((was, _step, index) => {
    const now = T0 + (index + 1) * 60_000;
    if (skips.includes(index)) {
      return playerReducer(was, { type: 'skip', now: (was.clock ?? now) + 1, step: index });
    }
    const ticked = playerReducer(was, { type: 'tick', now });
    return ticked.index === index
      ? playerReducer(ticked, { type: 'done', now, step: index })
      : ticked;
  }, player);
}

describe('a hit', () => {
  it('is a session finished with no move skipped', () => {
    const done = walk(start());
    expect(done.finishedAt).not.toBeNull();
    expect(isHit(done)).toBe(true);
    expect(isHit(walk(start(LEGS)))).toBe(true);
    expect(isHit(start())).toBe(false);
  });

  it('is not one with a move skipped, or ended early', () => {
    expect(isHit(walk(start(), [2]))).toBe(false);
    const early = playerReducer(start(), { type: 'finish', now: T0 + 60_000 });
    expect(isHit(early)).toBe(false);
  });

  it('is still one with a rest skipped', () => {
    const rested = walk(start(), [1]);
    expect(rested.skipped).toEqual([]);
    expect(isHit(rested)).toBe(true);
  });
});

describe('every rep of each main move', () => {
  it('is done when every round was, and not when one was skipped', () => {
    expect(moveResults(walk(start(LEGS)))).toEqual([
      { name: 'goblet squat', full: true },
      { name: 'wall sit', full: true },
    ]);
    const steps = stepsOf(LEGS);
    const sit = steps.findIndex((step) => step.kind === 'move' && step.move.name === 'Wall sit');
    expect(moveResults(walk(start(LEGS), [sit]))).toEqual([
      { name: 'goblet squat', full: true },
      { name: 'wall sit', full: false },
    ]);
  });

  it('is not done for a move whose rounds were left when it ended early', () => {
    const once = playerReducer(start(), { type: 'done', now: T0 + 1, step: 0 });
    const early = playerReducer(once, { type: 'finish', now: T0 + 2 });
    expect(moveResults(early)).toEqual([{ name: 'press-ups', full: false }]);
  });
});

describe('the workout kept on the phone', () => {
  it('keeps the programme it is and what was skipped', () => {
    const store = memoryStorage();
    const skipped = playerReducer(start(), { type: 'skip', now: T0 + 1, step: 0 });
    writePlayer(store, skipped);
    expect(readPlayer(store, T0 + 2)).toEqual(skipped);
    expect(skipped).toMatchObject({ programme: PROGRAMME_SESSION, skipped: [0] });
  });

  it('kept by an app before programmes, carries on with nothing skipped', () => {
    const store = memoryStorage();
    const { programme: _programme, skipped: _skipped, ...older } = start();
    store.setItem(PLAYER_STORAGE_KEY, JSON.stringify(older));
    expect(readPlayer(store, T0 + 2)).toMatchObject({ programme: null, skipped: [], index: 0 });
  });

  it('keeps its results once, as it ends, and a programme’s start as it starts', () => {
    const hook = readFileSync(join(__dirname, '..', 'use-player.ts'), 'utf8');
    expect(hook).toMatch(
      /if \(kept\.finishedAt === null && next\.finishedAt !== null\) keepResults\(next\);/,
    );
    expect(hook).toContain('noteStarted(input.programme.id)');
  });
});
