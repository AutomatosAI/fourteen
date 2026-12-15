// The week as it stands, for the Sunday round-up's table and for the words a coach is given in the
// group. Pure, like the rest of src/scoring/.
//
// `weekTableOf` takes only the people `include` names (the round-up leaves out anyone who has not
// agreed to the current wording), ranks them among themselves (equal scores share a rank, the next
// skips) and works out most improved among them. The crown is the one held now: the latest final
// week's. The bars are the group's, as the boards show them, with `onCourse`: done is at least the
// target × the season's days so far (today counted) ÷ the season's days, rounded up.
//
// `finalCrownsOf` lists every final week's crown with the week's first day in the season, the key
// of the crown event line: two seasons can share a calendar week (and its Monday), never a first
// day.

import { seasonDays } from '../groups/season.js';
import type { LocalNow } from './calendar.js';
import {
  barsOf,
  groupSeasonOf,
  lastFinalWeek,
  weekEntries,
  type Bar,
  type GroupInput,
  type GroupSeason,
  type PersonSeason,
} from './group.js';
import { mostImprovedOf, rankedOf } from './ranks.js';
import { isFinal, type Week } from './weeks.js';

export type TableRow = Readonly<{
  memberId: string;
  displayName: string;
  rank: number;
  score: number;
  outOf: number;
  sessions: number;
  dryDays: number;
  holdsCrown: boolean;
  mostImproved: Readonly<{ up: number }> | null;
  metTarget: boolean;
}>;

export type TableBar = Bar & Readonly<{ onCourse: boolean }>;

export type WeekTable = Readonly<{
  week: Readonly<{ number: number; monday: string; startsOn: string; endsOn: string }>;
  people: readonly TableRow[];
  bars: Readonly<{ sessions: TableBar; dryDays: TableBar }>;
}>;

export type FinalCrown = Readonly<{ week: number; monday: string; startsOn: string; holders: readonly string[] }>;

function improvedIn(people: readonly PersonSeason[], week: number): ReadonlyMap<string, number> {
  if (week < 2) return new Map();
  const before = new Map(weekEntries(people, week - 1).map((entry) => [entry.memberId, entry.value]));
  return mostImprovedOf(weekEntries(people, week), before);
}

/** The season's days so far: from its first day to today, both counted, never past its last. */
function daysSoFar(group: GroupSeason, input: GroupInput): number {
  const today = group.local.date;
  if (today < input.season.startsOn) return 0;
  const last = today > input.season.endsOn ? input.season.endsOn : today;
  return seasonDays(input.season.startsOn, last) ?? 0;
}

function onCourse(bar: Bar, soFar: number, days: number): TableBar {
  const due = days === 0 ? 0 : Math.ceil((bar.target * soFar) / days);
  return { ...bar, onCourse: bar.done >= due };
}

function rowsOf(group: GroupSeason, week: Week, include: (memberId: string) => boolean): TableRow[] {
  const people = group.people.filter((entry) => include(entry.person.memberId));
  const crown = lastFinalWeek(group);
  const holders = group.crowns.find((one) => one.week === crown?.number)?.holders ?? [];
  const improved = improvedIn(people, week.number);
  const byId = new Map(people.map((entry) => [entry.person.memberId, entry]));
  return rankedOf(weekEntries(people, week.number)).flatMap((ranked) => {
    const score = byId.get(ranked.memberId)?.weeks.get(week.number);
    const entry = byId.get(ranked.memberId);
    if (score === undefined || entry === undefined) return [];
    const up = improved.get(ranked.memberId);
    return [
      {
        memberId: ranked.memberId,
        displayName: entry.person.displayName,
        rank: ranked.rank,
        score: score.score,
        outOf: score.outOf,
        sessions: score.sessions.done,
        dryDays: score.dryDays,
        holdsCrown: holders.includes(ranked.memberId),
        mostImproved: up === undefined ? null : { up },
        metTarget: score.sessions.met,
      },
    ];
  });
}

/** A week's table: the current week's (the season's last once it has ended) unless a week begun so
 * far is named by its first day in the season; null before the season, or for a week not begun. */
export function weekTableOf(input: GroupInput, include: (memberId: string) => boolean, startsOn?: string): WeekTable | null {
  const group = groupSeasonOf(input);
  const week = startsOn === undefined ? group.current : (group.weeks.find((one) => one.startsOn === startsOn) ?? null);
  if (week === null) return null;
  const bars = barsOf(group, input.season);
  const days = seasonDays(input.season.startsOn, input.season.endsOn) ?? 0;
  const soFar = daysSoFar(group, input);
  return {
    week: { number: week.number, monday: week.monday, startsOn: week.startsOn, endsOn: week.endsOn },
    people: rowsOf(group, week, include),
    bars: { sessions: onCourse(bars.sessions, soFar, days), dryDays: onCourse(bars.dryDays, soFar, days) },
  };
}

/** Every final week's crown so far, oldest first, with the week's Monday and first day. */
export function finalCrownsOf(input: GroupInput): FinalCrown[] {
  const group = groupSeasonOf(input);
  return group.crowns.flatMap((crown) => {
    const week = group.weeks.find((one) => one.number === crown.week);
    return week === undefined ? [] : [{ week: crown.week, monday: week.monday, startsOn: week.startsOn, holders: crown.holders }];
  });
}

/** 19:00, in minutes after midnight: a week's round-up is due from then on its last day. */
export const ROUND_UP_MINUTES = 19 * 60;

/** Whether a week's round-up is due at `local`: from 19:00 on its last day until it is final (noon
 * the day after). */
export function roundUpDue(week: Week, local: LocalNow): boolean {
  if (isFinal(week, local)) return false;
  return local.date > week.endsOn || (local.date === week.endsOn && local.minutes >= ROUND_UP_MINUTES);
}
