// What comes with the app (PRD-002 US-204, US-205): the eight workouts and the six recipes, each
// with an id of its own that no server item has ("app-…"), found by id for the item screen. Pure.

import type { Content, ContentKind } from '../content';
import { STARTER_RECIPES } from './recipes';
import { STARTER_WORKOUTS } from './workouts';

export type Starter = Readonly<{ id: string; content: Content }>;

/** Every id of what comes with the app starts so; a server item's never does. */
export const STARTER_PREFIX = 'app-';

export function startersOf(kind: ContentKind): readonly Starter[] {
  return kind === 'workout' ? STARTER_WORKOUTS : STARTER_RECIPES;
}

export function starterById(id: string): Starter | null {
  return [...STARTER_WORKOUTS, ...STARTER_RECIPES].find((each) => each.id === id) ?? null;
}

export { STARTER_RECIPES, STARTER_WORKOUTS };
