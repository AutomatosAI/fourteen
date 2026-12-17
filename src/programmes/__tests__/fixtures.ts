// Programmes for the tests (docs/api.md, Programmes): four weeks of two sessions, and one whose
// words the safety gate holds back.

import type { Workout } from '../../book/content';
import type { Programme } from '../content';

const move = (name: string, reps: number | null, seconds: number | null, rest = 30) => ({
  name,
  reps,
  seconds,
  rest,
  note: null,
});

export const LEGS: Workout = {
  kind: 'workout',
  title: 'Legs',
  minutes: 30,
  kit: ['dumbbells'],
  parts: [
    { part: 'warm_up', rounds: 1, moves: [move('March on the spot', null, 60, 0)] },
    {
      part: 'main',
      rounds: 3,
      moves: [move('Goblet squat', 10, null), move('Wall sit', null, 30)],
    },
  ],
};

export const PUSH: Workout = {
  kind: 'workout',
  title: 'Push',
  minutes: 30,
  kit: [],
  parts: [{ part: 'main', rounds: 3, moves: [move('Press-ups', 8, null)] }],
};

export const PROGRAMME: Programme = {
  kind: 'programme',
  title: 'Four weeks, stronger legs',
  weeks: 4,
  sessions: [LEGS, PUSH],
  stepUp: { reps: 2, seconds: 10, extraRoundAt: [3] },
  note: 'Leave a day between the two.',
};

/** One move of one session names a medicine: the whole programme is held back. */
export const HELD_PROGRAMME: Programme = {
  ...PROGRAMME,
  sessions: [
    LEGS,
    {
      ...PUSH,
      parts: [
        {
          part: 'main',
          rounds: 1,
          moves: [{ ...move('Press-ups', 8, null), note: 'You deserve a pint after this.' }],
        },
      ],
    },
  ],
};

export const programmeItem = (over: Readonly<Record<string, unknown>> = {}) => ({
  id: 'b1c2d3e4-0000-4000-8000-000000000001',
  content: PROGRAMME,
  by: 'trainer',
  createdAt: '2026-12-17T09:00:00.000Z',
  ...over,
});
