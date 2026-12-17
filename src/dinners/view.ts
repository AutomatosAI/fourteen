// What the dinners' screen shows for a week (PRD-004 US-404), pure: Chef writing; else the form,
// when the person asked for it or the last ask stopped at what they typed; else Chef's draft, which
// waits for an answer before anything else; else the dinners kept; else the form. What the server
// holds is waited for only when it decides: a draft or a form asked for shows at once, offline too.

import type { Drafted } from './drafts';
import type { PlannerState } from './planner';
import type { KeptDinners } from './schemas';
import type { Weeks } from './week';

export type WeekView =
  | Readonly<{ kind: 'writing' }>
  | Readonly<{ kind: 'form' }>
  | Readonly<{ kind: 'draft'; draft: Drafted }>
  | Readonly<{ kind: 'loading' }>
  | Readonly<{ kind: 'failed' }>
  | Readonly<{ kind: 'kept'; dinners: Extract<KeptDinners, { kind: 'kept' }> }>;

export type ViewInput = Readonly<{
  week: string;
  planner: PlannerState;
  draft: Drafted | null;
  /** The person asked for the form (Ask again, Plan them again). */
  planning: boolean;
  kept: Readonly<{ data: KeptDinners | undefined; failed: boolean }>;
}>;

/** The last ask for this week stopped before it was sent: what was typed is to be changed. */
function stoppedAtTyped({ planner, week }: ViewInput): boolean {
  const { ended } = planner;
  if (ended?.week !== week) return false;
  return ended.outcome.kind === 'safety' || ended.outcome.kind === 'line';
}

export function weekViewOf(input: ViewInput): WeekView {
  const { planner, week, draft, kept } = input;
  if (planner.asking?.week === week) return { kind: 'writing' };
  if (input.planning || stoppedAtTyped(input)) return { kind: 'form' };
  if (draft !== null) return { kind: 'draft', draft };
  if (kept.data === undefined) return { kind: kept.failed ? 'failed' : 'loading' };
  return kept.data.kind === 'kept' ? { kind: 'kept', dinners: kept.data } : { kind: 'form' };
}

export type OpeningInput = Weeks &
  Readonly<{
    /** The nights of this week still to come. */
    left: number;
    /** This week's dinners as read; undefined until they are. */
    kept: KeptDinners | undefined;
    planner: PlannerState;
    /** The weeks with a draft to read. */
    drafted: readonly string[];
  }>;

/**
 * The week a screen opened with none named shows: the one Chef is writing or has written a draft
 * for; else this week's, but on a Sunday with no dinners for it the next one's, since only tonight
 * is left to plan. Null until this week's are read, when that decides it.
 */
export function openingWeek(input: OpeningInput): string | null {
  const { current, next, left, kept, planner, drafted } = input;
  const waiting = [planner.asking?.week, ...drafted].find(
    (week) => week === current || week === next,
  );
  if (waiting !== undefined) return waiting;
  if (left > 1) return current;
  if (kept === undefined) return null;
  return kept.kind === 'none' ? next : current;
}
