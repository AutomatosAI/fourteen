// Which of Today's every-day cards draw (PRD-002 US-206, US-207), pure. The challenge and
// "Training today?" belong to the day Today was read on: when that read is from an earlier day
// than the phone's (the phone kept it overnight, or no answer has come since midnight), they draw
// nothing rather than show yesterday as today: the dry card's own guard (readOnSameDay). Today is
// asked again on a new day (TodayScreen), and they come back with the fresh answer. "Something to
// do" outside a season names no day, so it stays.

import type { MemberRef } from '../group/member-ref';
import { checkedInToday, planDay, type PlanDay } from '../plans/ask';
import { trainingNowOf } from '../training-now/now';
import { readOnSameDay } from './dry-card';
import type { Challenge, Today } from './schemas';

export type EveryDayCardsShown = Readonly<{
  challenge: Challenge | null;
  day: PlanDay | null;
  somethingToDo: boolean;
  /** Who is training now (PRD-004 US-413): on the plan card, or a line of its own without one. */
  trainingNow: readonly MemberRef[];
}>;

export function everyDayCardsOf(
  input: Readonly<{ today: Today; nowMs: number; readAtMs: number }>,
): EveryDayCardsShown {
  const { today, nowMs, readAtMs } = input;
  const running = today.season.state === 'running';
  if (!readOnSameDay(nowMs, readAtMs))
    return { challenge: null, day: null, somethingToDo: !running, trainingNow: [] };
  return {
    challenge: running ? today.challenge : null,
    day: planDay(today.date, nowMs, checkedInToday(today)),
    somethingToDo: !running,
    trainingNow: trainingNowOf(input),
  };
}
