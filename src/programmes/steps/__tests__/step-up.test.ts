// What a session is at each step (PRD-004 US-412): reps and seconds by the programme's own step up,
// a round more at the steps it names, never past what a workout may hold.

import { describe, expect, it } from 'vitest';

import { WorkoutSchema } from '../../../book/content';
import { PROGRAMME } from '../../__tests__/fixtures';
import { sessionAt, stepWithin, topStep } from '../step-up';

const mainAt = (step: number) => sessionAt(PROGRAMME, 0, step)!.parts.at(-1)!;

describe('a session at its step', () => {
  it('is as Trainer wrote it at step 0', () => {
    expect(sessionAt(PROGRAMME, 0, 0)).toEqual(PROGRAMME.sessions[0]);
    expect(sessionAt(PROGRAMME, 2, 0)).toBeNull();
  });

  it('adds the reps and the seconds a step, in every part', () => {
    expect(mainAt(2).moves.map((move) => [move.reps, move.seconds])).toEqual([
      [14, null],
      [null, 50],
    ]);
    expect(sessionAt(PROGRAMME, 0, 2)!.parts[0]!.moves[0]!.seconds).toBe(80);
    expect(PROGRAMME.sessions[0]!.parts.at(-1)!.moves[0]!.reps).toBe(10);
  });

  it('adds a round to each part from the step the programme names', () => {
    expect([0, 1, 2, 3].map((step) => mainAt(step).rounds)).toEqual([3, 3, 3, 4]);
    expect(sessionAt(PROGRAMME, 0, 3)!.parts[0]!.rounds).toBe(2);
    const twice = { ...PROGRAMME, stepUp: { reps: 0, seconds: 0, extraRoundAt: [2, 3] } };
    expect(sessionAt(twice, 1, 3)!.parts[0]!.rounds).toBe(5);
  });

  it('stops at the last step, the weeks less one', () => {
    expect(topStep(PROGRAMME)).toBe(3);
    expect(stepWithin(PROGRAMME, 9)).toBe(3);
    expect(stepWithin(PROGRAMME, -1)).toBe(0);
    expect(sessionAt(PROGRAMME, 0, 9)).toEqual(sessionAt(PROGRAMME, 0, 3));
  });

  it('never goes past what a workout may hold: 100 reps, 1,800 seconds, 10 rounds', () => {
    const most = {
      ...PROGRAMME,
      sessions: [
        {
          ...PROGRAMME.sessions[0]!,
          parts: [
            {
              part: 'main' as const,
              rounds: 10,
              moves: [
                { name: 'Star jumps', reps: 99, seconds: null, rest: 0, note: null },
                { name: 'Walk', reps: null, seconds: 1_795, rest: 0, note: null },
              ],
            },
          ],
        },
      ],
    };
    const top = sessionAt(most, 0, 3)!;
    expect(top.parts[0]!.rounds).toBe(10);
    expect(top.parts[0]!.moves.map((move) => move.reps ?? move.seconds)).toEqual([100, 1_800]);
    expect(WorkoutSchema.safeParse(top).success).toBe(true);
  });
});
