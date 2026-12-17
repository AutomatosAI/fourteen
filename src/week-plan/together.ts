// The group's week (PRD-004 US-402; docs/api.md GET /v1/week-plan `together`): each day somebody is
// in, gathered by the part of the day, with the person's own name said as "You". A day with two or
// more people in is marked. "Me too" is offered on a day the person is not in yet, beside each part,
// and puts them in for that part, and for what the others said when they all said the same. A member
// who shares nothing is not in the answer at all, and nothing here says that anybody is missing. Pure.

import { daysOfWeek, type DayStripDay } from '../charts/day-strip';
import { listInWords } from '../lib/words';
import { PLAN_PARTS, type CheckInType, type PlanPart } from '../today/schemas';
import { dayOn } from './plan-draft';
import type { PlannedDay, TogetherDay, TogetherMember } from './schemas';
import { TOGETHER_COPY } from './strings';

/** Two or more people in: the day's mark. */
export const TOGETHER_FROM = 2;

export const isTogether = (day: TogetherDay): boolean => day.members.length >= TOGETHER_FROM;

/** One part of a day, and who is in for it. */
export type PartIn = Readonly<{
  part: PlanPart;
  /** What they all said, or null when they differ or have not said. */
  type: CheckInType | null;
  names: readonly string[];
}>;

const nameOf = ({ member }: TogetherMember) =>
  member.you ? TOGETHER_COPY.you : member.displayName;

function sharedType(members: readonly TogetherMember[]): CheckInType | null {
  const first = members[0]?.type ?? null;
  return members.every((each) => each.type === first) ? first : null;
}

export function partsIn(day: TogetherDay): readonly PartIn[] {
  return PLAN_PARTS.flatMap((part) => {
    const members = day.members.filter((each) => each.part === part);
    if (members.length === 0) return [];
    return [{ part, type: sharedType(members), names: members.map(nameOf) }];
  });
}

/** "Me too" is for a day the person is not in: neither in the group's week nor by their own days. */
export function offersMeToo(day: TogetherDay, mine: readonly PlannedDay[]): boolean {
  return dayOn(mine, day.date) === null && !day.members.some(({ member }) => member.you);
}

/** What "Me too" keeps: their part, and their type when they share one. */
export function meTooDay(date: string, beside: PartIn): PlannedDay {
  return { date, part: beside.part, type: beside.type };
}

/** The strip over the group's week: a ring for one person in, a disc in a ring for more. */
export function togetherStrip(
  week: string,
  today: string,
  together: readonly TogetherDay[],
): readonly DayStripDay[] {
  return daysOfWeek(week, today, (date) => {
    const day = together.find((each) => each.date === date);
    if (date < today) return { state: 'off', words: TOGETHER_COPY.gone };
    if (day === undefined) return { state: 'none', words: TOGETHER_COPY.nobodyDay };
    return {
      state: isTogether(day) ? 'several' : 'planned',
      words: TOGETHER_COPY.dayIn(listInWords(day.members.map(nameOf)), isTogether(day)),
    };
  });
}
