// The one figure a person adds to the goal: the money their dry days kept this season, the same as
// Me says it (src/drinks/drinks.ts keptOf), in whole units and never over what the server takes. It
// is worked out here, on the phone, and only it and its sign are sent (api.ts). Also what stands in
// the way of adding, and the total as it would be with it. Pure.

import { keptOf, type Drinks } from '../drinks/drinks';
import type { Today } from '../today/schemas';
import type { Figure } from './api';
import { FIGURE_MOST, type Goal } from './schemas';

export type DryDays = Pick<Today['dry'], 'doing' | 'seasonDays'>;

/** The figure now, or null with no usual week on this phone or for a person not doing dry days. */
export function figureOf(usual: Drinks, dry: DryDays): Figure | null {
  if (usual === null || !dry.doing) return null;
  const amount = Math.min(FIGURE_MOST, Math.max(0, keptOf(usual, dry.seasonDays).money));
  return { amount, currency: usual.currency };
}

export type Blocker = 'notDry' | 'noUsualWeek' | 'currency' | null;

/** Why the figure cannot be added to this goal, if anything. */
export function blockerOf(usual: Drinks, dry: DryDays, goal: Pick<Goal, 'currency'>): Blocker {
  if (!dry.doing) return 'notDry';
  if (usual === null) return 'noUsualWeek';
  return usual.currency === goal.currency ? null : 'currency';
}

/** What the group would see once the person adds: the total and how many add to it. */
export function goalWith(goal: Goal, figure: Figure): Pick<Goal, 'total' | 'adding'> {
  return { total: goal.total + figure.amount, adding: goal.adding + 1 };
}

/** How much of the bar is lit, out of the target: never past its end. */
export function lit(goal: Goal): number {
  return goal.target === null ? 0 : Math.min(goal.total, goal.target);
}

export function reached(goal: Goal): boolean {
  return goal.target !== null && goal.total >= goal.target;
}
