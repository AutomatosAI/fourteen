// Which day Today asks about (PRD-002 US-207): "Training today?" in the morning, until the person
// has checked in today, and "Training tomorrow?" from noon on the phone's clock. Today's date is
// the server's (the group's clock); tomorrow is the day after it. Works before, during and between
// seasons. Pure.

import { addDays } from '../lib/calendar';
import type { Plan, Plans, Today } from '../today/schemas';

/** From this hour on the phone's clock, Today asks about tomorrow. */
export const NOON_HOUR = 12;

export type PlanDay = Readonly<{ day: 'today' | 'tomorrow'; date: string }>;

/** Whether the person has a session on today's date already (the week's own record). */
export function checkedInToday(today: Today): boolean {
  return today.week?.days.some((day) => day.date === today.date && day.session) ?? false;
}

export function planDay(todayDate: string, nowMs: number, checkedInToday: boolean): PlanDay | null {
  if (new Date(nowMs).getHours() >= NOON_HOUR) {
    return { day: 'tomorrow', date: addDays(todayDate, 1) };
  }
  return checkedInToday ? null : { day: 'today', date: todayDate };
}

/** The day's plans: the person's own, and everyone else's. */
export function plansOf(plans: Plans, day: PlanDay['day']) {
  const list = plans[day];
  return {
    mine: list.find((plan) => plan.member.you) ?? null,
    others: list.filter((plan) => !plan.member.you),
  };
}

/** "Me too" is offered beside a friend's plan unless the person's is already the same. */
export function offersMeToo(mine: Plan | null, theirs: Plan): boolean {
  return mine === null || mine.part !== theirs.part || mine.type !== theirs.type;
}
