// One person's season as the scoring sees it, and their week score. Pure.
//
// Targets: each change is kept with the Monday of the week it was made in, and a week is scored by
// the latest change made in or before it. So a change counts from the week it is made in, and a
// week already final keeps its score: nothing ever changes the targets of a week that has begun
// before the change. Until a person sets any, they score as 3 sessions a week and doing dry days.
//
// A person's days in a week: the week's days in the season, on or after the day they joined.
// The week score (docs/api.md): 1 a dry day (up to 7), 1 a check-in day (up to 5), and 2 for
// meeting the person's own sessions a week, prorated to their days (× days ÷ 7, rounded up).
// A day scores as it stands: an answer or a check-in on an open day counts at once.

import { dayStateOf, localDateOf, type LocalNow } from './calendar.js';
import type { Week } from './weeks.js';

export const DEFAULT_TARGETS: Targets = Object.freeze({ sessionsAWeek: 3, dry: true });
export const DRY_POINTS_MAX = 7;
export const SESSION_POINTS_MAX = 5;
export const TARGET_BONUS = 2;
const DAYS_PER_WEEK = 7;

export const CHECK_IN_TYPES = ['run', 'walk', 'cycle', 'swim', 'strength', 'hiit', 'yoga', 'sport', 'other'] as const;
export type CheckInType = (typeof CHECK_IN_TYPES)[number];
export const CHECK_IN_SOURCES = ['health', 'manual'] as const;
export type CheckInSource = (typeof CHECK_IN_SOURCES)[number];
export type Answer = 'dry' | 'drink';

export type Targets = Readonly<{ sessionsAWeek: number; dry: boolean }>;
export type TargetsFrom = Targets & Readonly<{ fromMonday: string }>;
export type DryAnswer = Readonly<{ answer: Answer; answeredAt: Date }>;
/** What a check-in with an origin was read from. Kept here and never answered to an app. */
export const CHECK_IN_ORIGIN = 'health_connect';
export type CheckInOrigin = typeof CHECK_IN_ORIGIN;
export type TypedSession = Readonly<{ startedAt: Date; minutes: number; type: CheckInType }>;
export type CheckIn = Readonly<{
  date: string;
  startedAt: Date;
  minutes: number;
  type: CheckInType;
  source: CheckInSource;
  /** Read from Health Connect: never a coach's to know (health-connect.ts). None: Apple Health, or typed. */
  origin?: CheckInOrigin;
  /** The typed check-in a Health Connect one took the place of. */
  typed?: TypedSession;
}>;

/** A current member and everything they have answered this season. */
/** What a member shares with the group (docs/api.md, "What the group sees"); both, unless said. */
export type Shares = Readonly<{ checkIns: boolean; dryDays: boolean }>;

export const SHARES_ALL: Shares = Object.freeze({ checkIns: true, dryDays: true });

export type PersonRecord = Readonly<{
  memberId: string;
  displayName: string;
  joinedAt: Date;
  /** Left out: shares both. */
  shares?: Shares;
  targets: readonly TargetsFrom[];
  dry: ReadonlyMap<string, DryAnswer>;
  checkIns: ReadonlyMap<string, CheckIn>;
}>;

export type DryStatus = Answer | 'open' | 'missed' | 'to_come' | 'off';

export type WeekScore = Readonly<{
  dates: readonly string[];
  doingDry: boolean;
  score: number;
  /** The score's three parts (pointsOf). */
  points: WeekPoints;
  outOf: number;
  sessions: Readonly<{ done: number; target: number; met: boolean }>;
  dryDays: number;
}>;

/** The targets a week is scored by: the latest change made in or before it. */
export function targetsIn(rows: readonly TargetsFrom[], monday: string): Targets {
  const inForce = rows
    .filter((row) => row.fromMonday <= monday)
    .reduce<TargetsFrom | null>((latest, row) => (latest === null || row.fromMonday > latest.fromMonday ? row : latest), null);
  return inForce === null ? DEFAULT_TARGETS : { sessionsAWeek: inForce.sessionsAWeek, dry: inForce.dry };
}

/** The latest change, as the person set it; null until they set one. */
export function latestTargets(rows: readonly TargetsFrom[]): Targets | null {
  const latest = [...rows].sort((a, b) => (a.fromMonday < b.fromMonday ? 1 : -1))[0];
  return latest === undefined ? null : { sessionsAWeek: latest.sessionsAWeek, dry: latest.dry };
}

export function joinedOnOf(person: Pick<PersonRecord, 'joinedAt'>, zone: string): string {
  return localDateOf(person.joinedAt, zone);
}

/** The person's days in a week: the week's days (already cut to the season) from the day they joined. */
export function personDatesIn(week: Week, dates: readonly string[], joinedOn: string): string[] {
  return dates.filter((date) => date >= week.startsOn && date <= week.endsOn && date >= joinedOn);
}

/** The session target for a week of `days` of the person's days. */
export function sessionTargetOf(sessionsAWeek: number, days: number): number {
  return Math.ceil((sessionsAWeek * days) / DAYS_PER_WEEK);
}

/** What a perfect run of `days` scores. */
export function outOfOf(days: number, doingDry: boolean): number {
  return (doingDry ? Math.min(days, DRY_POINTS_MAX) : 0) + Math.min(days, SESSION_POINTS_MAX) + TARGET_BONUS;
}

/** A week score's three parts (PRD-001 6.4): its dry days (up to 7), its check-in days (up to 5) and
 * the 2 for meeting the target. The score is always their sum. */
export type WeekPoints = Readonly<{ dryDays: number; checkIns: number; target: number }>;

/** The points a week's dry days, check-in days and target give: THE one formula of the week score. */
export function pointsOf(dryDays: number, done: number, met: boolean): WeekPoints {
  return {
    dryDays: Math.min(dryDays, DRY_POINTS_MAX),
    checkIns: Math.min(done, SESSION_POINTS_MAX),
    target: met ? TARGET_BONUS : 0,
  };
}

/** The person's score for a week, as it stands; null when none of the week's days is theirs. */
export function weekScoreOf(person: PersonRecord, week: Week, dates: readonly string[]): WeekScore | null {
  if (dates.length === 0) return null;
  const targets = targetsIn(person.targets, week.monday);
  const dryDays = targets.dry ? dates.filter((date) => person.dry.get(date)?.answer === 'dry').length : 0;
  const done = dates.filter((date) => person.checkIns.has(date)).length;
  const target = sessionTargetOf(targets.sessionsAWeek, dates.length);
  const met = done >= target;
  const points = pointsOf(dryDays, done, met);
  return {
    dates,
    doingDry: targets.dry,
    score: points.dryDays + points.checkIns + points.target,
    points,
    outOf: outOfOf(dates.length, targets.dry),
    sessions: { done, target, met },
    dryDays,
  };
}

/** How a day's dry question stands for the person. */
export function dryStatusOf(person: PersonRecord, date: string, doing: boolean, local: LocalNow): DryStatus {
  if (!doing) return 'off';
  const answer = person.dry.get(date)?.answer;
  if (answer !== undefined) return answer;
  const state = dayStateOf(date, local);
  if (state === 'closed') return 'missed';
  return state;
}

/** What the person shares with the group. */
export const sharesOf = (person: PersonRecord): Shares => person.shares ?? SHARES_ALL;

/** On the score boards: sharing both check-ins and dry days (the score is the two together). */
export const onScoreBoard = (person: PersonRecord): boolean => {
  const shares = sharesOf(person);
  return shares.checkIns && shares.dryDays;
};
