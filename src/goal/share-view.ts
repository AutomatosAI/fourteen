// What the switch "Add my money kept" says (PRD-004 US-410): whether it shows, the note under it
// while it is on, and the sheet's preview of what the group would see. Pure.

import type { Drinks } from '../drinks/drinks';
import { moneyWords } from '../drinks/strings';
import type { Sharing } from '../sharing/schemas';
import type { Figure } from './api';
import { blockerOf, goalWith, type DryDays } from './figure';
import type { Goal } from './schemas';
import { GOAL_SHARE_COPY } from './strings';

/** With a goal to add to, or a figure still in one; never from a server before goals. */
export function showsGoalShare(
  sharing: Pick<Sharing, 'goal'> | undefined,
  goal: Goal | null | undefined,
): boolean {
  if (sharing?.goal === undefined || goal === undefined) return false;
  return goal !== null || sharing.goal;
}

/**
 * Who sees the money kept, over every group the person is in: 'total' while any of them has it in its
 * goal, and null while that is not known, so it is never said to be only theirs when it may not be.
 * A person who never agreed to the wording that names it has it in none.
 */
export function moneySeen(
  agreed: boolean,
  groups: readonly (Pick<Sharing, 'goal'> | undefined)[],
): 'you' | 'total' | null {
  if (!agreed) return 'you';
  if (groups.some((sharing) => sharing?.goal === true)) return 'total';
  return groups.every((sharing) => sharing !== undefined) ? 'you' : null;
}

export type ShareState = Readonly<{
  sharing: Pick<Sharing, 'goal' | 'steppedBack'>;
  goal: Goal | null;
  usual: Drinks;
  /** Today's dry days; undefined while not read yet. */
  dry: DryDays | undefined;
}>;

/** The line under the switch while it is on: what a person adding should know now. */
export function shareNote({ sharing, goal, usual, dry }: ShareState): string | null {
  if (sharing.goal !== true || goal === null) return null;
  if (sharing.steppedBack === true) return GOAL_SHARE_COPY.steppedBack;
  const blocker = dry === undefined ? null : blockerOf(usual, dry, goal);
  if (blocker === 'notDry') return GOAL_SHARE_COPY.staleNotDry;
  if (usual === null) return GOAL_SHARE_COPY.staleUsualWeek;
  if (blocker === 'currency') return GOAL_SHARE_COPY.staleCurrency(usual.currency, goal.currency);
  return goal.adding === 1 ? GOAL_SHARE_COPY.onAlone : null;
}

/** "Porto trip, €230 kept between 4 of you": what the group sees once the figure is in. */
export function previewLine(goal: Goal, figure: Figure): string {
  const after = goalWith(goal, figure);
  return GOAL_SHARE_COPY.preview(goal.title, moneyWords(goal.currency, after.total), after.adding);
}

/** The line the sheet says before it is turned on: whose figure the total would be. */
export function aloneLine(goal: Goal): string {
  return goal.adding === 0 ? GOAL_SHARE_COPY.alone : GOAL_SHARE_COPY.moves;
}
