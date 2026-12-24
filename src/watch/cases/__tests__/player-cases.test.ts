// player.json is what the phone's player answers today (player-cases.ts): it fails here when it is
// stale. Run `npx tsx src/watch/cases/write.ts` to write it again; the watch's own tests
// (targets/watch/Core/Tests/FourteenCoreTests/PlayerCasesTests.swift) then say whether its Swift has
// to change too. The rest holds that the cases cover what they are for.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { currentStep, type PlayerAction } from '../../../workouts/player';
import { STEPS_MOST } from '../../../together/schemas';
import { CrossingPlayerSchema } from '../../messages-workout';
import { STATES } from '../action-cases';
import type { CaseState } from '../play';
import { playerCases, playerCasesText } from '../player-cases';
import { CASE_WORKOUTS } from '../workouts';

const read = () => readFileSync(path.join(__dirname, '..', 'player.json'), 'utf8');
const cases = playerCases();
const named = (words: string) => cases.actions.filter((each) => each.name.includes(words));
const whole = (state: CaseState) => ({ ...state, workout: CASE_WORKOUTS[state.workout] });

describe('player.json', () => {
  it('is what the phone’s player answers today', () => {
    // compared by what it says, so a formatter run over it is no change
    expect(JSON.parse(read())).toEqual(JSON.parse(playerCasesText()));
  });

  it('names each case once', () => {
    const names = cases.actions.map((each) => each.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('holds only states that may cross to the watch', () => {
    const states = [
      ...cases.starts.map((each) => each.state),
      ...cases.actions.flatMap((each) => [each.state, each.result]),
      ...cases.ends.map((each) => each.state),
      ...cases.stale.map((each) => each.state),
    ];
    for (const state of states) {
      expect(CrossingPlayerSchema.parse(whole(state))).toEqual(whole(state));
    }
  });
});

describe('the cases cover', () => {
  it('every action, from every kind of step, running, paused and finished', () => {
    const kinds = Object.values(STATES).map(({ player }) => {
      const step = currentStep(player);
      const kind = step?.kind === 'move' && step.move.seconds !== null ? 'timed' : step?.kind;
      return `${kind ?? 'finished'}${player.pausedAt === null ? '' : ', paused'}`;
    });
    expect(new Set(kinds)).toEqual(
      new Set([
        'move',
        'rest',
        'timed',
        'move, paused',
        'rest, paused',
        'timed, paused',
        'finished',
      ]),
    );
    const tried = new Set(named('soon after').map((each) => `${each.action.type}`));
    const every: PlayerAction['type'][] = ['done', 'skip', 'pause', 'resume', 'tick', 'finish'];
    expect(tried).toEqual(new Set(every));
  });

  it('five minutes away through a rest and a timed move, stopping at the next move in reps', () => {
    const [away] = named('five minutes away: through a rest and a timed move');
    expect(away?.state.index).toBe(1);
    expect(away?.result).toMatchObject({ index: 4, clock: null, finishedAt: null });
  });

  it('a second press that changes nothing', () => {
    for (const pressed of ['Done', 'Skip']) {
      const [second] = named(`${pressed} pressed twice: second`);
      expect(second?.result).toEqual(second?.state);
    }
  });

  it('a workout that ends by its last step, by its clock, and early', () => {
    expect(named('the last move: Done')[0]?.result.finishedAt).not.toBeNull();
    expect(named('ended by itself')[0]?.result.finishedAt).not.toBeNull();
    expect(named('finished early: Finish')[0]?.result).toMatchObject({ index: 2, clock: null });
  });

  it('the longest workout there can be, with every move skipped', () => {
    const [last] = named('the longest workout: every move skipped');
    expect(last?.result.skipped).toHaveLength(STEPS_MOST);
    expect(last?.result.finishedAt).not.toBeNull();
  });

  it('states kept, and states kept too long, on both sides of each edge', () => {
    for (const kept of ['running', 'paused', 'finished']) {
      const found = cases.stale.filter((each) => each.name.startsWith(kept));
      expect(new Set(found.map((each) => each.stale))).toEqual(new Set([true, false]));
    }
  });

  it('a finish too short for the week and one that is not', () => {
    expect(new Set(cases.ends.map((each) => each.offer))).toEqual(new Set(['short', 'offer']));
  });
});
