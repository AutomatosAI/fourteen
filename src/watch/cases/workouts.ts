// The workouts the player's cases are played on (player-cases.ts): short ones that hold each kind of
// step, one of a single move, and the longest a workout may be (src/book/content.ts). Made up.

import type { Move, Part, Workout } from '../../book/content';

const reps = (name: string, count: number, rest: number): Move => ({
  name,
  reps: count,
  seconds: null,
  rest,
  note: null,
});
const timed = (name: string, seconds: number, rest: number): Move => ({
  name,
  reps: null,
  seconds,
  rest,
  note: null,
});

const main = (moves: Move[], rounds = 1): Part => ({ part: 'main', rounds, moves });
const workout = (title: string, minutes: number, parts: Part[], kit: string[] = []): Workout => ({
  kind: 'workout',
  title,
  minutes,
  kit,
  parts,
});

/** The most moves a part may have, and the most rounds. */
const MOVES_MOST = 12;
const ROUNDS_MOST = 10;
const longest = (move: Move): Workout =>
  workout(
    'The longest there can be',
    120,
    (['warm_up', 'main', 'cool_down'] as const).map((part) => ({
      part,
      rounds: ROUNDS_MOST,
      moves: Array.from({ length: MOVES_MOST }, () => move),
    })),
  );

export const CASE_WORKOUTS = {
  /** Squats (reps), rest 30, plank 40 s, rest 20, lunges (reps): as the player's own tests have it. */
  mixed: workout('Squats, plank, lunges', 20, [
    main([reps('Squats', 10, 30), timed('Plank', 40, 20), reps('Lunges', 8, 0)]),
  ]),
  /** Every step has a clock, and the last ends by itself. */
  timed: workout('Against the clock', 20, [
    main([timed('Star jumps', 40, 20), timed('Plank', 30, 0)], 3),
  ]),
  /** Three parts, two rounds, a note, and a move with no rest after it. */
  parts: workout(
    'Warm up, work, cool down',
    30,
    [
      { part: 'warm_up', rounds: 1, moves: [timed('March on the spot', 60, 0)] },
      main(
        [{ ...reps('Press ups', 12, 45), note: 'On your knees is fine.' }, reps('Rows', 10, 0)],
        2,
      ),
      { part: 'cool_down', rounds: 1, moves: [timed('Stretch', 30, 15)] },
    ],
    ['A band'],
  ),
  oneMove: workout('One move', 5, [main([reps('Burpees', 100, 60)])]),
  oneTimedMove: workout('One hold', 5, [main([timed('Wall sit', 45, 60)])]),
  longest: longest(reps('Squats', 100, 300)),
  longestTimed: longest(timed('Row', 1800, 300)),
} as const satisfies Readonly<Record<string, Workout>>;

export type CaseWorkout = keyof typeof CASE_WORKOUTS;
