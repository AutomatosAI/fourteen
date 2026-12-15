// A plan in words (PRD-002 US-207): when, from its date against today's on the phone's clock, and
// what. The chat's `plan` line and Today's card say it the same way. Pure.

import { addDays, weekdayName } from '../lib/calendar';
import type { CheckInType, PlanPart } from '../today/schemas';
import { PLAN_LINE_COPY, TYPE_IN_LINE, WHEN_WORDS } from './strings';

export function whenWords(date: string, part: PlanPart, today: string): string {
  if (date === today) return WHEN_WORDS.today[part];
  if (date === addDays(today, 1)) return WHEN_WORDS.tomorrow[part];
  return WHEN_WORDS.other(weekdayName(date), part);
}

/** "a run tomorrow morning", "tomorrow morning". */
export function planWords(date: string, part: PlanPart, type: CheckInType | null, today: string) {
  const when = whenWords(date, part, today);
  return type === null ? when : `${TYPE_IN_LINE[type]} ${when}`;
}

/** The chat's line: "Bob is in for a run tomorrow morning." */
export function planLine(
  name: string,
  plan: Readonly<{ date: string; part: PlanPart; type: CheckInType | null }>,
  today: string,
): string {
  const when = whenWords(plan.date, plan.part, today);
  return plan.type === null
    ? PLAN_LINE_COPY.line(name, when)
    : PLAN_LINE_COPY.lineWith(name, TYPE_IN_LINE[plan.type], when);
}
