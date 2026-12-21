// The book as the server answers it (PRD-002 US-205, GET /v1/book), for the tests. Nothing here is
// a real person.

import { RecipeSchema, WorkoutSchema } from '../content';

export const BOB = Object.freeze({ memberId: 'm-bob', displayName: 'Bob', you: false });
export const SAM = Object.freeze({ memberId: 'm-sam', displayName: 'Sam', you: true });

const reps = (name: string, count: number, rest: number) => ({
  name,
  reps: count,
  seconds: null,
  rest,
  note: 'Slow, to a depth that feels comfortable.',
});
const timed = (name: string, seconds: number, rest: number) => ({
  name,
  reps: null,
  seconds,
  rest,
  note: null,
});

export const WORKOUT = WorkoutSchema.parse({
  kind: 'workout',
  title: 'Twenty minutes, no kit',
  minutes: 20,
  kit: ['a mat'],
  parts: [
    {
      part: 'warm_up',
      rounds: 1,
      moves: [timed('March on the spot', 60, 0), reps('Bodyweight squats', 10, 0)],
    },
    {
      part: 'main',
      rounds: 3,
      moves: [reps('Squats', 12, 20), reps('Press-ups', 8, 20), timed('Plank', 30, 60)],
    },
    { part: 'cool_down', rounds: 1, moves: [timed('Child’s pose', 45, 0)] },
  ],
});

export const RECIPE = RecipeSchema.parse({
  kind: 'recipe',
  title: 'Chicken and chickpea tray bake',
  minutes: 45,
  serves: 4,
  ingredients: [
    { item: 'chicken thighs, skin on', amount: '8', food: { id: 481429, grams: 720 } },
    { item: 'olive oil', amount: '2 tbsp', food: { id: 1735730, grams: 27 } },
    { item: 'salt and pepper', amount: null },
  ],
  steps: ['Heat the oven to 200°C (180°C fan).', 'Roast for 35 to 40 minutes, and serve.'],
  note: 'One tin to wash.',
});

export function bookItem(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    content: WORKOUT,
    by: 'trainer',
    shared: false,
    addedBy: null,
    createdAt: '2027-01-17T09:00:00.000Z',
    ...overrides,
  };
}

/** A coach's workout with a line the safety gate holds back. */
export const HELD_WORKOUT = Object.freeze({
  ...WORKOUT,
  title: 'Have a beer tonight.',
});
