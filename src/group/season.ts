// The season (PRD-001 6.1, 6.4; docs/api.md POST /v1/groups): the January preset, how a season reads
// ("1 to 31 January"), how many days it has, and the targets the server proposes, worked out here
// only to show them before the group exists (Start a group, step 2). The server's own numbers win
// as soon as there is a group: they follow the group as friends join. Pure; dates are read as
// written (YYYY-MM-DD), never through a clock or a time zone.

import { SEASON_COPY } from './strings';

export type SeasonDates = Readonly<{ startsOn: string; endsOn: string }>;

/** The January preset: Friday 1 January to Sunday 31 January 2027 (PRD-001 6.1). */
export const JANUARY_2027: SeasonDates = Object.freeze({
  startsOn: '2027-01-01',
  endsOn: '2027-01-31',
});

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const SESSIONS_A_WEEK = 3;
const DAYS_A_WEEK = 7;

type Day = Readonly<{ year: number; month: number; day: number }>;

function dayOf(date: string): Day {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return { year, month, day };
}

function utcOf({ year, month, day }: Day): number {
  return Date.UTC(year, month - 1, day);
}

/** The season's days, both ends counted: 31 for January. */
export function seasonDays({ startsOn, endsOn }: SeasonDates): number {
  return Math.round((utcOf(dayOf(endsOn)) - utcOf(dayOf(startsOn))) / MS_PER_DAY) + 1;
}

export type Targets = Readonly<{ sessions: number; dryDays: number }>;

/**
 * The targets the server proposes (docs/api.md): sessions, people × round(3 × days ÷ 7); dry days,
 * people × days. 13 and 31 for one person in January.
 */
export function proposedTargets(people: number, days: number): Targets {
  return Object.freeze({
    sessions: people * Math.round((SESSIONS_A_WEEK * days) / DAYS_A_WEEK),
    dryDays: people * days,
  });
}

function monthName(month: number): string {
  return SEASON_COPY.months[month - 1] ?? '';
}

/** "1 January". */
export function dayAndMonth(date: string): string {
  const { day, month } = dayOf(date);
  return `${day} ${monthName(month)}`;
}

/** "1 to 31 January"; "15 January to 14 February"; a year only when the two differ. */
export function seasonLabel({ startsOn, endsOn }: SeasonDates): string {
  const start = dayOf(startsOn);
  const end = dayOf(endsOn);
  const endWords = `${end.day} ${monthName(end.month)}`;
  if (start.year !== end.year) {
    return SEASON_COPY.span(
      `${start.day} ${monthName(start.month)} ${start.year}`,
      `${endWords} ${end.year}`,
    );
  }
  if (start.month === end.month) return SEASON_COPY.span(String(start.day), endWords);
  return SEASON_COPY.span(`${start.day} ${monthName(start.month)}`, endWords);
}
