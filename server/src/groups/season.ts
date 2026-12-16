// A season's numbers: its length, the bounds on a group, and the proposed targets.
//
// Days count both ends: 1 to 31 January is 31 days. A target left null is "proposed", worked out
// from the group's current members and the season's days (docs/api.md):
//   sessions: people × round(3 × days ÷ 7), at least 1 each      dry days: people × days
// so it follows the group as people join. A number the owner sets is theirs and stays.

/** In January a group holds up to 20 people (PRD-001 R10). The database holds the same number. */
export const GROUP_MAX_PEOPLE = 20;
export const SEASON_MAX_DAYS = 92;
/** One check-in and one dry day a person a day: no target can be met past this. */
export const TARGET_MAX = GROUP_MAX_PEOPLE * SEASON_MAX_DAYS;
const SESSIONS_PER_WEEK = 3;
const DAYS_PER_WEEK = 7;
const MS_PER_DAY = 86_400_000;
const DATE_SHAPE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A calendar date's day number (days since 1970-01-01), or null when it is not a real date. */
export function dayNumberOf(date: string): number | null {
  const match = DATE_SHAPE.exec(date);
  if (match === null) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const ms = Date.UTC(year, month - 1, day);
  const back = new Date(ms);
  const real = back.getUTCFullYear() === year && back.getUTCMonth() === month - 1 && back.getUTCDate() === day;
  return real ? ms / MS_PER_DAY : null;
}

/** The season's days, both ends counted; null when either date is not real. */
export function seasonDays(startsOn: string, endsOn: string): number | null {
  const start = dayNumberOf(startsOn);
  const end = dayNumberOf(endsOn);
  return start === null || end === null ? null : end - start + 1;
}

/** True when `endsOn` comes after `startsOn` and the season is at most SEASON_MAX_DAYS long. */
export function isSeasonLength(startsOn: string, endsOn: string): boolean {
  const days = seasonDays(startsOn, endsOn);
  return days !== null && days >= 2 && days <= SEASON_MAX_DAYS;
}

export function proposedSessions(people: number, days: number): number {
  return people * Math.max(1, Math.round((SESSIONS_PER_WEEK * days) / DAYS_PER_WEEK));
}

export function proposedDryDays(people: number, days: number): number {
  return people * days;
}

export type Target = Readonly<{ value: number; proposed: boolean }>;

export type Targets = Readonly<{ sessions: Target; dryDays: Target }>;

/** The two targets as a member sees them: the owner's number, or the proposed one. */
export function targetsOf(
  set: Readonly<{ sessions: number | null; dryDays: number | null }>,
  people: number,
  days: number,
): Targets {
  return {
    sessions:
      set.sessions === null ? { value: proposedSessions(people, days), proposed: true } : { value: set.sessions, proposed: false },
    dryDays:
      set.dryDays === null ? { value: proposedDryDays(people, days), proposed: true } : { value: set.dryDays, proposed: false },
  };
}
