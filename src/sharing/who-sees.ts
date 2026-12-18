// Who sees each figure about the person (US-117): "Only you" or "The group sees this", from the
// contract's table (docs/api.md, What the group sees: "Who sees each figure about the caller") and
// the person's switches, never from a field of an answer. One case for each row of the table:
// __tests__/who-sees.test.ts walks every row. Until the switches are read, a figure the switches
// could hide is labelled as the group seeing it: the label never claims a figure is private when it
// may not be. While the person has stepped back (US-302) the group sees them as with both switches
// off, and the labels say so. Kilos are never sent, so they are never here (src/weight labels them
// "Only you"); the weight board's figure is, while the person shares a percent (US-303). Pure.

import type { Seen } from '../today/WhoSees';
import { seenSwitches, type Sharing } from './schemas';

/** Every figure about the person the table names, by the answer it comes in. */
export const FIGURES = [
  /** GET /v1/today `dry.today`, `dry.yesterday`: the answers. */
  'today.dry.answers',
  /** GET /v1/today `dry.streak`. */
  'today.dry.streak',
  /** GET /v1/today `week.days[].dry`. */
  'today.week.days.dry',
  /** GET /v1/today `dry.seasonDays`. */
  'today.dry.seasonDays',
  /** GET /v1/today `week.score`. */
  'today.week.score',
  /** GET /v1/today `week.outOf`. */
  'today.week.outOf',
  /** GET /v1/today `week.sessions.done`. */
  'today.week.sessions.done',
  /** GET /v1/today `week.days[].session`. */
  'today.week.days.session',
  /** GET /v1/today `week.sessions.target`. */
  'today.week.sessions.target',
  /** GET /v1/today `week.sessions.met`. */
  'today.week.sessions.met',
  /** GET /v1/today the person's own entry in `group.trainedToday`. */
  'today.group.trainedToday.you',
  /** GET /v1/today `group.*` totals. */
  'today.group.totals',
  /** GET /v1/today `group.forfeit`. */
  'today.group.forfeit',
  /** GET /v1/today `pint`. */
  'today.pint',
  /** GET /v1/today `challenge.you` (PRD-002 US-206). */
  'today.challenge.you',
  /** GET /v1/today `challengesDone`. */
  'today.challengesDone',
  /** GET /v1/today the person's own entry in `plans` (US-207). */
  'today.plans.you',
  /** GET /v1/book `mine`: the person's own book, until they share an item (US-205). */
  'book.mine',
  /** GET /v1/me/days `session` (type and minutes). */
  'days.session',
  /** GET /v1/me/days `dry`. */
  'days.dry',
  /** GET /v1/me `targets.sessionsAWeek`. */
  'me.targets.sessionsAWeek',
  /** GET /v1/me `targets.dry`: whether the person does dry days. */
  'me.targets.dry',
  /** GET /v1/boards: everything in it. */
  'boards',
  /** GET /v1/boards `weight`: the person's row on the weight board (US-303). */
  'boards.weight',
  /** GET /v1/week-plan `days`, and the person's own row in `together` (PRD-004 US-401, US-402). */
  'weekPlan.days',
  /** POST /v1/week-plan/proposal `days`: suggested, kept nowhere. */
  'weekPlan.proposal',
  /** GET /v1/leagues/current: the teams' figures (PRD-004 US-408). */
  'league.teams',
  /** GET /v1/groups/current `goal.total`, `goal.adding` (US-410). */
  'group.goal',
] as const;
export type Figure = (typeof FIGURES)[number];

/** Who sees a figure, given the switches: the same for every reading of the table. */
type Fixed = 'you' | 'group' | 'league' | 'total';
type Rule = Fixed | 'checkIns' | 'dryDays' | 'both' | 'weight';

const RULES: Readonly<Record<Figure, Rule>> = Object.freeze({
  'today.dry.answers': 'you',
  'today.dry.streak': 'you',
  'today.week.days.dry': 'you',
  'today.dry.seasonDays': 'dryDays',
  'today.week.score': 'both',
  'today.week.outOf': 'both',
  'today.week.sessions.done': 'checkIns',
  'today.week.days.session': 'checkIns',
  'today.week.sessions.target': 'you',
  'today.week.sessions.met': 'both',
  'today.group.trainedToday.you': 'checkIns',
  'today.group.totals': 'group',
  'today.group.forfeit': 'group',
  'today.pint': 'you',
  'today.challenge.you': 'you',
  'today.challengesDone': 'you',
  'today.plans.you': 'checkIns',
  'book.mine': 'you',
  'days.session': 'checkIns',
  'days.dry': 'you',
  'me.targets.sessionsAWeek': 'you',
  'me.targets.dry': 'dryDays',
  boards: 'group',
  'boards.weight': 'weight',
  'weekPlan.days': 'checkIns',
  'weekPlan.proposal': 'you',
  'league.teams': 'league',
  'group.goal': 'total',
});

const FIXED: readonly Rule[] = ['you', 'group', 'league', 'total'];
const isFixed = (rule: Rule): rule is Fixed => FIXED.includes(rule);

const seen = (shown: boolean): Seen => (shown ? 'group' : 'you');

/** Each rule over the switches as the group meets them. */
const SEEN_BY: Readonly<Record<Rule, (sharing: Sharing) => Seen>> = {
  you: () => 'you',
  group: () => 'group',
  league: () => 'league',
  total: () => 'total',
  checkIns: (sharing) => seen(sharing.checkIns),
  dryDays: (sharing) => seen(sharing.dryDays),
  both: (sharing) => seen(sharing.checkIns && sharing.dryDays),
  weight: (sharing) => seen(sharing.weight != null && sharing.steppedBack !== true),
};

/**
 * The label for a figure: 'group' ("The group sees this"), 'you' ("Only you"), or, for a figure that
 * is never one person's, 'league' or 'total' (the words say what is seen). `sharing` is the
 * person's switches, or undefined while they are not read yet.
 */
export function whoSees(figure: Figure, sharing: Sharing | undefined): Seen {
  const rule = RULES[figure];
  if (isFixed(rule)) return rule;
  return sharing === undefined ? 'group' : SEEN_BY[rule](seenSwitches(sharing));
}
