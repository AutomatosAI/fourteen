// The check-in by hand (C-13; US-107; docs/api.md POST /v1/check-ins): a type, a length of 20 to
// 600 minutes and a start time on the phone's clock, sent with source "manual". A session that has
// not finished (its start plus its minutes later than now) is never offered: the server refuses one
// (409 session_not_finished), so the length and the start move together to keep its end at or
// before now. The days offered are the ones Today's checkInDays names (the dates the server takes a
// check-in for right now, oldest first), on the phone's clock: the start goes back to the local
// midnight of the oldest, and the session ends by the local midnight after the newest (so with
// yesterday open and today not one of the person's days, nothing runs into today). The server
// works out the day from the start; the app never names it. Pure: every moment is handed in, in
// epoch ms.

import { clockTime } from '../lib/calendar';
import { localMidnightAfter, localMidnightOf, startOfLocalDay } from '../lib/local-day';
import type { ManualCheckIn } from './api';
import type { CheckIn, CheckInType } from './schemas';
import { CHECK_IN_COPY } from './strings';

export const MINUTES_FEWEST = 20;
export const MINUTES_MOST = 600;
export const MINUTES_STEP = 5;
export const START_STEP_MINUTES = 15;
export const FIRST_MINUTES = 45;
export const FIRST_TYPE: CheckInType = 'strength';

const MS_PER_MINUTE = 60_000;
const STEP_MS = MINUTES_STEP * MS_PER_MINUTE;

export type Draft = Readonly<{ type: CheckInType; minutes: number; startMs: number }>;

/** The limits a draft is held to: the earliest start, and the latest end. */
export type Bounds = Readonly<{ earliestMs: number; latestMs: number }>;

export { startOfLocalDay };

/**
 * The open days' limits on the phone's clock: from the local midnight of the oldest date to now, or
 * to the local midnight after the newest when that comes first. null when no day takes one now.
 */
export function boundsOf(nowMs: number, checkInDays: readonly string[]): Bounds | null {
  const oldest = checkInDays[0];
  const newest = checkInDays.at(-1);
  if (oldest === undefined || newest === undefined) return null;
  return {
    earliestMs: localMidnightOf(oldest),
    latestMs: Math.min(nowMs, localMidnightAfter(newest)),
  };
}

export type CheckInActions = Readonly<{
  /** Check in by hand: a day takes a check-in now and Today's week shows no session on it. */
  checkIn: boolean;
  /** Today's week shows a session today. */
  checkedInToday: boolean;
  /** Take back today's: today has a session and still takes a check-in. */
  takeBack: boolean;
}>;

/** What the week card offers, from Today's checkInDays and nothing else about the season. */
export function checkInActions(
  todayDate: string,
  checkInDays: readonly string[],
  weekDays: readonly Readonly<{ date: string; session: boolean }>[],
): CheckInActions {
  const withSession = new Set(weekDays.filter((day) => day.session).map((day) => day.date));
  const checkedInToday = withSession.has(todayDate);
  return {
    checkIn: checkInDays.some((date) => !withSession.has(date)),
    checkedInToday,
    takeBack: checkedInToday && checkInDays.includes(todayDate),
  };
}

const endOf = (draft: Draft) => draft.startMs + draft.minutes * MS_PER_MINUTE;
const floorToStep = (ms: number) => Math.floor(ms / STEP_MS) * STEP_MS;

/** True when the session has ended by the latest end: the only kind the app offers to send. */
export function finished(draft: Draft, bounds: Bounds): boolean {
  return endOf(draft) <= bounds.latestMs && draft.startMs >= bounds.earliestMs;
}

/** 45 minutes ending at or before now; shorter when the day has not had 45 minutes yet. */
export function firstDraft(bounds: Bounds): Draft {
  const start = Math.max(
    bounds.earliestMs,
    floorToStep(bounds.latestMs - FIRST_MINUTES * MS_PER_MINUTE),
  );
  const room = Math.floor((bounds.latestMs - start) / STEP_MS) * MINUTES_STEP;
  const minutes = Math.min(FIRST_MINUTES, Math.max(MINUTES_FEWEST, room));
  return { type: FIRST_TYPE, minutes, startMs: start };
}

export function withType(draft: Draft, type: CheckInType): Draft {
  return { ...draft, type };
}

export function canShorter(draft: Draft): boolean {
  return draft.minutes - MINUTES_STEP >= MINUTES_FEWEST;
}

export function shorter(draft: Draft): Draft {
  return canShorter(draft) ? { ...draft, minutes: draft.minutes - MINUTES_STEP } : draft;
}

/** Five minutes longer: the end moves later while it can, else the start moves earlier. */
function lengthened(draft: Draft, bounds: Bounds): Draft | null {
  if (draft.minutes + MINUTES_STEP > MINUTES_MOST) return null;
  const longer = { ...draft, minutes: draft.minutes + MINUTES_STEP };
  if (endOf(longer) <= bounds.latestMs) return longer;
  const moved = { ...longer, startMs: draft.startMs - STEP_MS };
  return moved.startMs >= bounds.earliestMs ? moved : null;
}

export function canLonger(draft: Draft, bounds: Bounds): boolean {
  return lengthened(draft, bounds) !== null;
}

export function longer(draft: Draft, bounds: Bounds): Draft {
  return lengthened(draft, bounds) ?? draft;
}

const START_STEP_MS = START_STEP_MINUTES * MS_PER_MINUTE;

export function canEarlier(draft: Draft, bounds: Bounds): boolean {
  return draft.startMs - START_STEP_MS >= bounds.earliestMs;
}

export function earlier(draft: Draft, bounds: Bounds): Draft {
  return canEarlier(draft, bounds) ? { ...draft, startMs: draft.startMs - START_STEP_MS } : draft;
}

export function canLater(draft: Draft, bounds: Bounds): boolean {
  return endOf(draft) + START_STEP_MS <= bounds.latestMs;
}

export function later(draft: Draft, bounds: Bounds): Draft {
  return canLater(draft, bounds) ? { ...draft, startMs: draft.startMs + START_STEP_MS } : draft;
}

/** "Today, 07:30" or "Yesterday, 21:00", on the phone's clock. */
export function startWords(startMs: number, nowMs: number): string {
  const today = startOfLocalDay(nowMs) <= startMs;
  const day = today ? CHECK_IN_COPY.today : CHECK_IN_COPY.yesterday;
  return CHECK_IN_COPY.started(day, clockTime(new Date(startMs)));
}

/** What is sent: the start as an ISO time, the minutes and the type (source "manual", api.ts). */
export function sessionOf(draft: Draft): ManualCheckIn {
  return {
    startedAt: new Date(draft.startMs).toISOString(),
    minutes: draft.minutes,
    type: draft.type,
  };
}

/**
 * True when the server kept this check-in: one a day, so an answer naming another (one already
 * there, read from Health or typed earlier) means this one was not added (docs/api.md: 200 with the
 * check-in already there).
 */
export function wasAdded(
  sent: ManualCheckIn,
  kept: CheckIn,
  source: CheckIn['source'] = 'manual',
): boolean {
  return (
    kept.source === source &&
    kept.type === sent.type &&
    kept.minutes === sent.minutes &&
    Date.parse(kept.startedAt) === Date.parse(sent.startedAt)
  );
}
