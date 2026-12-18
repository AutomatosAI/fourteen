// Your training on Me, over today, this week or this month: the person's sessions by kind as rings
// (src/charts/rings.ts). This week, each kind's ring is out of the week's target, beside a ring for
// them all with the server's own done and target; this month, out of the month's sessions; today,
// the day's one session with its minutes. The kinds are counted from the days the server lists
// (GET /v1/me/days), as Today counts the ticks in its list; no score and no total is worked out
// here (R6). Every ring has its words: what it counts, and out of how many. Pure.

import type { Period } from '../charts/periods';
import { shareOf } from '../charts/rings';
import { daysOfWeek, type DayStripDay } from '../charts/day-strip';
import type { CheckInType, Today, Week } from '../today/schemas';
import { CHECK_IN_TYPES } from '../today/schemas';
import { CHECK_IN_COPY } from '../today/strings';
import type { DayRange, MyDay } from './api';
import { monthOf } from './month';
import { TRAINING_COPY } from './strings';

export type Ring = Readonly<{
  key: string;
  /** In the middle of the ring: "2", or a session's minutes. */
  figure: string;
  share: number;
  label: string;
  /** Under the label: "2 of 3", "45 min". */
  words: string;
  /** What VoiceOver and TalkBack hear for it. */
  says: string;
}>;

export type Training = Readonly<{
  rings: readonly Ring[];
  /** What a ring is out of, in words; null with no rings. */
  note: string | null;
  /** Said in place of the rings when there are none. */
  empty: string | null;
}>;

/** The days to ask for: the calendar month, or the week alone when it runs over the month's edge. */
export function rangeFor(period: Period, today: Today): DayRange {
  const month = monthOf(today.date);
  const week = today.week;
  if (period !== 'week' || week === null) return month;
  const inside = week.startsOn >= month.from && week.endsOn <= month.to;
  return inside ? month : { from: week.startsOn, to: week.endsOn };
}

type Count = Readonly<{ type: CheckInType; count: number }>;

/** How many sessions of each kind, most first, then in the check-in's own order. */
function byKind(days: readonly MyDay[]): readonly Count[] {
  const types = days.flatMap((day) => (day.session === null ? [] : [day.session.type]));
  return CHECK_IN_TYPES.map((type) => ({
    type,
    count: types.filter((each) => each === type).length,
  }))
    .filter((each) => each.count > 0)
    .sort((a, b) => b.count - a.count);
}

const within = (days: readonly MyDay[], from: string, to: string) =>
  days.filter((day) => day.date >= from && day.date <= to);

function countRing(key: string, label: string, done: number, target: number): Ring {
  return {
    key,
    figure: String(done),
    share: shareOf(done, target),
    label,
    words: TRAINING_COPY.of(done, target),
    says: TRAINING_COPY.ringSays(label, done, target),
  };
}

const kindRings = (counts: readonly Count[], target: number): readonly Ring[] =>
  counts.map(({ type, count }) => countRing(type, CHECK_IN_COPY.types[type], count, target));

function todayTraining(today: Today, days: readonly MyDay[]): Training {
  const session = days.find((day) => day.date === today.date)?.session ?? null;
  if (session === null) return { rings: [], note: null, empty: TRAINING_COPY.noneToday };
  const label = CHECK_IN_COPY.types[session.type];
  const ring: Ring = {
    key: session.type,
    figure: String(session.minutes),
    share: 1,
    label,
    words: CHECK_IN_COPY.minutes(session.minutes),
    says: `${label}: ${CHECK_IN_COPY.minutes(session.minutes)}`,
  };
  return { rings: [ring], note: TRAINING_COPY.todayNote, empty: null };
}

function weekTraining(week: Week | null, days: readonly MyDay[]): Training {
  if (week === null) return { rings: [], note: null, empty: TRAINING_COPY.noWeek };
  const { done, target } = week.sessions;
  const counts = byKind(within(days, week.startsOn, week.endsOn));
  const all = countRing('all', TRAINING_COPY.all, done, target);
  return {
    rings: [all, ...kindRings(counts, target)],
    note: TRAINING_COPY.weekNote(target),
    empty: null,
  };
}

function monthTraining(today: Today, days: readonly MyDay[]): Training {
  const { from, to } = monthOf(today.date);
  const counts = byKind(within(days, from, to));
  const total = counts.reduce((sum, each) => sum + each.count, 0);
  if (total === 0) return { rings: [], note: null, empty: TRAINING_COPY.noneThisMonth };
  return { rings: kindRings(counts, total), note: TRAINING_COPY.monthNote(total), empty: null };
}

export function trainingOf(period: Period, today: Today, days: readonly MyDay[]): Training {
  if (period === 'today') return todayTraining(today, days);
  return period === 'week' ? weekTraining(today.week, days) : monthTraining(today, days);
}

/** The week's days as a strip: a disc for a day trained, nothing for one not the person's. */
export function trainingDays(week: Week, today: string): readonly DayStripDay[] {
  return daysOfWeek(week.startsOn, today, (date) => {
    const day = week.days.find((each) => each.date === date);
    if (day === undefined) return { state: 'off', words: TRAINING_COPY.notYours };
    return day.session
      ? { state: 'done', words: TRAINING_COPY.trained }
      : { state: 'none', words: '' };
  });
}
