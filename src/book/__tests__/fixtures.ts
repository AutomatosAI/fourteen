// The book as the server answers it (PRD-002 US-205, GET /v1/book), for the tests. Nothing here is
// a real person.

import { STARTER_RECIPES } from '../starters/recipes';
import { STARTER_WORKOUTS } from '../starters/workouts';

export const BOB = Object.freeze({ memberId: 'm-bob', displayName: 'Bob', you: false });
export const SAM = Object.freeze({ memberId: 'm-sam', displayName: 'Sam', you: true });

export const WORKOUT = STARTER_WORKOUTS[0]!.content;
export const RECIPE = STARTER_RECIPES[0]!.content;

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
