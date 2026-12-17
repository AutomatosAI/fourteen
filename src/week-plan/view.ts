// What the week screen shows for one week (PRD-004 US-401): the week being changed; the week kept;
// a suggestion, on its way, here or failed; else nothing planned. Read from what the server holds,
// what was suggested and what the person is changing. Pure.

import type { PlannedDay, WeekDays, WeekPlan } from './schemas';

export type Proposal = Readonly<{
  data: WeekDays | undefined;
  isPending: boolean;
  isError: boolean;
}>;

export type WeekView =
  | Readonly<{ kind: 'loading' }>
  | Readonly<{ kind: 'failed' }>
  | Readonly<{ kind: 'changing'; days: readonly PlannedDay[] }>
  | Readonly<{ kind: 'suggesting' }>
  | Readonly<{ kind: 'notSuggested' }>
  | Readonly<{ kind: 'suggested'; days: readonly PlannedDay[] }>
  | Readonly<{ kind: 'kept'; days: readonly PlannedDay[] }>
  | Readonly<{ kind: 'none' }>;

export type WeekViewOf = Readonly<{
  plan: WeekPlan | undefined;
  failed: boolean;
  /** The week as the person is changing it, or null. */
  changing: readonly PlannedDay[] | null;
  proposal: Proposal;
}>;

function proposalView({ data, isPending, isError }: Proposal): WeekView | null {
  if (isPending) return { kind: 'suggesting' };
  if (isError) return { kind: 'notSuggested' };
  return data === undefined ? null : { kind: 'suggested', days: data.days };
}

export function weekViewOf({ plan, failed, changing, proposal }: WeekViewOf): WeekView {
  if (plan === undefined) return { kind: failed ? 'failed' : 'loading' };
  if (changing !== null) return { kind: 'changing', days: changing };
  const suggested = proposalView(proposal);
  if (suggested !== null) return suggested;
  return plan.days.length > 0 ? { kind: 'kept', days: plan.days } : { kind: 'none' };
}

/** The days the strip marks: the ones on screen, or the ones kept while a suggestion is made. */
export function stripOf(view: WeekView, plan: WeekPlan | undefined): readonly PlannedDay[] {
  return 'days' in view ? view.days : (plan?.days ?? []);
}

/**
 * Whether to ask for a suggestion as the screen opens: nothing is planned, by an answer read since
 * it opened (never the one the phone kept), and none has been asked for.
 */
export function asksAtOnce(
  view: WeekView,
  read: Readonly<{ isFetchedAfterMount: boolean; isRefetchError: boolean }>,
): boolean {
  return view.kind === 'none' && read.isFetchedAfterMount && !read.isRefetchError;
}
