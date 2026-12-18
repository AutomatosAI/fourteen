// The week's sessions, suggested (docs/api.md, "The week plan"; PRD-004 US-401). Pure: a rule, not a
// model (R7). Today, the person's sessions, who else is in and the nights to keep clear come in as
// arguments.
//
// How many: the person's sessions a week, less the days of this week they have trained on already and
// the plans already standing. A standing plan stays in the answer as it is, so using the answer takes
// back nothing the group has been told.
//
// Which days: of the days left (one with a check-in is done; today only while a part of it is still to
// come), the set that, in this order,
// 1. has the fewest days running, the week's trained and planned days counted: none when there is room;
// 2. has the weekdays they trained on most in the last four weeks;
// 3. has the most of the others in;
// 4. comes first in the calendar.
// A week has seven days, so every set is looked at (at most 128).
//
// Which part of the day: the one they usually start in on that weekday; else the one most of the others
// in that day are in; else the one they usually start in; else the evening. Never the morning after a
// night to keep clear, nor the evening of it: then the next part of the day that is free.

import type { PlanData } from '../chat/event-data.js';
import { PLAN_PARTS } from '../chat/event-data.js';
import { addDays, datesFrom, dayOf, type LocalNow } from '../scoring/calendar.js';
import { LAST_OF_WEEK } from './week-line.js';

export type Part = PlanData['part'];

/** A session they did: its day and when it started, in minutes of the day, on the group's clock. */
export type Session = Readonly<{ date: string; minutes: number }>;

export type ProposalAsk = Readonly<{
  /** The week's Monday. */
  week: string;
  local: LocalNow;
  sessionsAWeek: number;
  sessions: readonly Session[];
  /** Their own plans standing in the week, from today on. */
  planned: readonly PlanData[];
  /** Every day another member is in, as the person may see them. */
  others: readonly Readonly<{ date: string; part: Part }>[];
  /** The nights whose evening and morning after stay clear. */
  nights: readonly string[];
}>;

/** "Their last four weeks": today and the 27 days before it, so each weekday is in it four times. */
export const USUAL_DAYS = 28;
const DAYS_PER_WEEK = 7;
const HOUR = 60;
/** A session starting before this minute is in this part of the day; today's part is offered until then. */
const PART_ENDS: Readonly<Record<Part, number>> = { morning: 11 * HOUR, midday: 16 * HOUR, evening: 21 * HOUR };
/** The part of the day for a person with nothing to go by. */
const USUAL_PART: Part = 'evening';

/** The part of the day a session started in. */
export function partOf(minutes: number): Part {
  if (minutes < PART_ENDS.morning) return 'morning';
  return minutes < PART_ENDS.midday ? 'midday' : 'evening';
}

const weekdayOf = (date: string): number => ((dayOf(date) % DAYS_PER_WEEK) + DAYS_PER_WEEK) % DAYS_PER_WEEK;

/** The part most of them are, the earlier on a tie; null for none. */
function mostOf(parts: readonly Part[]): Part | null {
  const count = (part: Part): number => parts.filter((one) => one === part).length;
  return PLAN_PARTS.reduce<Part | null>((best, part) => (count(part) > (best === null ? 0 : count(best)) ? part : best), null);
}

/** The parts of a day a session may be put in. */
function freePartsOf(ask: ProposalAsk, date: string): Part[] {
  return PLAN_PARTS.filter((part) => {
    if (date === ask.local.date && ask.local.minutes >= PART_ENDS[part]) return false;
    if (part === 'morning' && ask.nights.includes(addDays(date, -1))) return false;
    return !(part === 'evening' && ask.nights.includes(date));
  });
}

/** The wanted part when it is free, else the next one that is, else the last one before it. */
function partFor(free: readonly Part[], wanted: Part): Part {
  const next = free.find((part) => PLAN_PARTS.indexOf(part) >= PLAN_PARTS.indexOf(wanted));
  return next ?? free.at(-1) ?? wanted;
}

type Day = Readonly<{ date: string; part: Part; usual: number; others: number }>;

function usualSessions(ask: ProposalAsk): Session[] {
  const since = addDays(ask.local.date, 1 - USUAL_DAYS);
  return ask.sessions.filter((session) => session.date >= since && session.date <= ask.local.date);
}

/** The days a session may still be put on, each with its part and what speaks for it. */
function openDaysOf(ask: ProposalAsk, taken: ReadonlySet<string>): Day[] {
  const from = ask.week > ask.local.date ? ask.week : ask.local.date;
  const usual = usualSessions(ask);
  const usualPart = mostOf(usual.map((session) => partOf(session.minutes)));
  return datesFrom(from, addDays(ask.week, LAST_OF_WEEK)).flatMap((date) => {
    const free = freePartsOf(ask, date);
    if (taken.has(date) || free.length === 0) return [];
    const onWeekday = usual.filter((session) => weekdayOf(session.date) === weekdayOf(date)).map((session) => partOf(session.minutes));
    const others = ask.others.filter((one) => one.date === date).map((one) => one.part);
    const wanted = mostOf(onWeekday) ?? mostOf(others) ?? usualPart ?? USUAL_PART;
    return [{ date, part: partFor(free, wanted), usual: onWeekday.length, others: others.length }];
  });
}

/** How many of the dates have the day after them among the dates too. */
function runningIn(dates: ReadonlySet<string>): number {
  return [...dates].filter((date) => dates.has(addDays(date, 1))).length;
}

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

/** Every set of `size` of the days, the one first in the calendar first. */
function setsOf(days: readonly Day[], size: number): Day[][] {
  if (size === 0) return [[]];
  return days.flatMap((day, index) => setsOf(days.slice(index + 1), size - 1).map((rest) => [day, ...rest]));
}

/** What a set is judged by, the first that differs deciding: lower is better. */
function scoreOf(set: readonly Day[], taken: ReadonlySet<string>): readonly number[] {
  const dates = new Set([...taken, ...set.map((day) => day.date)]);
  return [runningIn(dates), -sum(set.map((day) => day.usual)), -sum(set.map((day) => day.others))];
}

function isBetter(a: readonly number[], b: readonly number[]): boolean {
  const index = a.findIndex((value, at) => value !== b[at]);
  return index >= 0 && (a[index] ?? 0) < (b[index] ?? 0);
}

/** The best set; the first one on a tie, so the one first in the calendar. */
function bestOf(days: readonly Day[], size: number, taken: ReadonlySet<string>): readonly Day[] {
  const scored = setsOf(days, size).map((set) => ({ set, score: scoreOf(set, taken) }));
  return scored.reduce((best, one) => (isBetter(one.score, best.score) ? one : best)).set;
}

/** The week's sessions, in date order: the plans standing, and the days suggested with no type. */
export function proposalOf(ask: ProposalAsk): PlanData[] {
  const last = addDays(ask.week, LAST_OF_WEEK);
  const trained = ask.sessions.map((session) => session.date).filter((date) => date >= ask.week && date <= last);
  const taken = new Set([...trained, ...ask.planned.map((plan) => plan.date)]);
  const days = openDaysOf(ask, taken);
  const size = Math.min(days.length, Math.max(0, ask.sessionsAWeek - taken.size));
  const chosen = bestOf(days, size, taken).map((day): PlanData => ({ date: day.date, part: day.part, type: null }));
  return [...ask.planned, ...chosen].sort((a, b) => (a.date < b.date ? -1 : 1));
}
