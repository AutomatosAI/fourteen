// A person's dry streak, their season's dry days, and whether a day takes an answer. Pure.
//
// The streak counts dry answers back from today, through the person's days:
//   - an answered `dry` counts and the count goes on back;
//   - today unanswered is skipped (it is still to be asked);
//   - yesterday unanswered while it is still open is skipped too, and the streak is `waiting`;
//   - a drink, or a closed day with no answer (missed), ends it;
//   - a day in a week the person is not doing dry days ends it quietly.
// Its state names the words the app shows: `waiting` (yesterday still open and not answered),
// `running` (the count stands), `restarts` (a drink or a missed day ended it with nothing since:
// it starts again tonight) or `starts` (nothing counted yet).
//
// Which days take an answer (docs/api.md, "A season that starts any day"): a day of the current
// season, on or after the day the person joined, while it is open. One more: the last day of the
// season before, answered the morning after (yesterday, until noon) while the current season has
// not begun, so a season with none straight after it closes as any season does. Once another
// season has begun, that day is closed (`day_closed`); a day of an older season, or of none, is
// `not_in_season`.

import { addDays, dayStateOf, mondayOf, type LocalNow } from './calendar.js';
import { targetsIn, type PersonRecord } from './person.js';
import { inSeason, seasonStateOf, type SeasonDates } from './weeks.js';

export type StreakState = 'running' | 'waiting' | 'restarts' | 'starts';
export type Streak = Readonly<{ days: number; state: StreakState }>;
export type DayRefusal = 'not_in_season' | 'day_closed';

/** The current season, and the one before it (null when there is none). */
export type DaySeasons = Readonly<{ season: SeasonDates; previous: SeasonDates | null }>;

type Walk = Readonly<{ days: number; waiting: boolean; ended: boolean }>;
type Step = 'count' | 'skip' | 'wait' | 'end' | 'stop';

const later = (a: string, b: string): string => (a > b ? a : b);

function stepOf(person: PersonRecord, date: string, local: LocalNow): Step {
  if (!targetsIn(person.targets, mondayOf(date)).dry) return 'stop';
  const answer = person.dry.get(date)?.answer;
  if (answer === 'dry') return 'count';
  if (answer === 'drink') return 'end';
  if (dayStateOf(date, local) === 'closed') return 'end';
  return date === local.date ? 'skip' : 'wait';
}

function walkBack(person: PersonRecord, from: string, to: string, local: LocalNow): Walk {
  let walk: Walk = { days: 0, waiting: false, ended: false };
  for (let date = from; date >= to; date = addDays(date, -1)) {
    const step = stepOf(person, date, local);
    if (step === 'end') return { ...walk, ended: true };
    if (step === 'stop') return walk;
    if (step === 'count') walk = { ...walk, days: walk.days + 1 };
    if (step === 'wait') walk = { ...walk, waiting: true };
  }
  return walk;
}

/** The person's dry streak as it stands. */
export function streakOf(person: PersonRecord, season: SeasonDates, joinedOn: string, local: LocalNow): Streak {
  const from = local.date < season.endsOn ? local.date : season.endsOn;
  const to = later(season.startsOn, joinedOn);
  const walk = from < to ? { days: 0, waiting: false, ended: false } : walkBack(person, from, to, local);
  if (walk.waiting) return { days: walk.days, state: 'waiting' };
  if (walk.days > 0) return { days: walk.days, state: 'running' };
  return { days: 0, state: walk.ended ? 'restarts' : 'starts' };
}

/** The person's longest run of dry answers in the season so far, from the day they joined to today:
 * the same steps as the streak, walked forward; an open day not yet answered neither counts nor ends
 * a run. 0 for a person never doing dry days. */
export function longestDryStreakOf(person: PersonRecord, season: SeasonDates, joinedOn: string, local: LocalNow): number {
  const to = local.date < season.endsOn ? local.date : season.endsOn;
  let run = 0;
  let best = 0;
  for (let date = later(season.startsOn, joinedOn); date <= to; date = addDays(date, 1)) {
    const step = stepOf(person, date, local);
    if (step === 'count') run += 1;
    if (step === 'end' || step === 'stop') run = 0;
    best = Math.max(best, run);
  }
  return best;
}

/** The person's dry days this season: each `dry` answer on a day of a week they were doing them. */
export function seasonDryDaysOf(person: PersonRecord, season: SeasonDates): number {
  return [...person.dry.entries()].filter(
    ([date, answer]) =>
      answer.answer === 'dry' && inSeason(season, date) && targetsIn(person.targets, mondayOf(date)).dry,
  ).length;
}

/** Why a day takes no answer from the person, or null when it does. */
export function dayRefusalOf(seasons: DaySeasons, joinedOn: string, date: string, local: LocalNow): DayRefusal | null {
  if (date < joinedOn) return 'not_in_season';
  const open = dayStateOf(date, local) === 'open';
  if (inSeason(seasons.season, date)) return open ? null : 'day_closed';
  const { previous } = seasons;
  if (previous === null || !inSeason(previous, date)) return 'not_in_season';
  const waiting = seasonStateOf(seasons.season, local.date) === 'before';
  return waiting && open ? null : 'day_closed';
}

/** Whether a day is one of the person's for the dry question: a day of the current season from the
 * day they joined, or the season before's last day while it still takes an answer. */
export function isAskedDay(seasons: DaySeasons, joinedOn: string, date: string, local: LocalNow): boolean {
  if (inSeason(seasons.season, date)) return date >= joinedOn;
  return dayRefusalOf(seasons, joinedOn, date, local) === null;
}

/** The days a check-in (or a dry answer) is taken for now, oldest first: yesterday and today, each
 * while dayRefusalOf takes it. The check-in routes refuse by the same rule, so the two agree. */
export function openDaysOf(seasons: DaySeasons, joinedOn: string, local: LocalNow): string[] {
  return [addDays(local.date, -1), local.date].filter((date) => dayRefusalOf(seasons, joinedOn, date, local) === null);
}
