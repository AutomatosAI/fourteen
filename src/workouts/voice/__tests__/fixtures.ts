// One small workout for the voice's tests: a reps move, a long timed move, a rest and a short timed
// move. Steps: 0 Squats (reps), 1 rest 30, 2 Plank 40 s, 3 March 20 s.

import type { Workout } from '../../../book/content';
import { playerReducer, startPlayer, type Player, type PlayerAction } from '../../player';

export const WORKOUT: Workout = {
  kind: 'workout',
  title: 'Short one',
  minutes: 20,
  kit: [],
  parts: [
    {
      part: 'main',
      rounds: 1,
      moves: [
        { name: 'Squats', reps: 12, seconds: null, rest: 30, note: 'Push through your heels.' },
        { name: 'Plank', reps: null, seconds: 40, rest: 0, note: null },
        { name: 'March on the spot', reps: null, seconds: 20, rest: 0, note: null },
      ],
    },
  ],
};

export const START = 1_800_000_000_000;

export const started = (over: Partial<Player> = {}): Player => ({
  ...startPlayer({ itemId: null, type: 'strength', workout: WORKOUT, now: START }),
  ...over,
});

export const act = (player: Player, ...actions: readonly PlayerAction[]): Player =>
  actions.reduce(playerReducer, player);

/** Squats done one second in: the rest runs from there. */
export const resting = (): Player => act(started(), { type: 'done', now: START + 1_000, step: 0 });
export const REST_AT = START + 1_000;

/** The rest skipped at two seconds: Plank runs from there. */
export const planking = (): Player => act(resting(), { type: 'skip', now: START + 2_000, step: 1 });
export const PLANK_AT = START + 2_000;
