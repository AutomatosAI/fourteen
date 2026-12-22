// What GET /v1/today and GET /v1/me/days answer, worked out from the group's season. Pure.
//
// Today: the person's dry question (today and yesterday, the streak, the season's dry days), their
// current week (its score, out of what, the sessions against their prorated target, and each of
// their days), and the group's (its two bars, the forfeit, who has trained today). Before the
// season there is no week and no question today; once it has ended there is no question today and
// the week is the season's last, while yesterday (the season's last day) stays open until noon.
// "The season" is the current one (groups/current-season.ts); the season before it only lends its
// last day to the morning after, while the current one has not begun (streak.ts).

import { addDays, datesFrom, dayStateOf, localNowOf, mondayOf, type LocalNow } from './calendar.js';
import { barsOf, groupSeasonOf, type Bar, type GroupInput, type PersonSeason } from './group.js';
import type { Week } from './weeks.js';
import { dryStatusOf, joinedOnOf, sharesOf, targetsIn, type Answer, type CheckInSource, type DryStatus, type PersonRecord } from './person.js';
import { isAskedDay, openDaysOf, seasonDryDaysOf, streakOf, type DaySeasons, type Streak } from './streak.js';
import { inSeason, type SeasonDates, type SeasonState } from './weeks.js';

type DryDay = Readonly<{ date: string; answer: Answer | null; answeredAt: string | null }>;

export type TodayView = Readonly<{
  date: string;
  season: Readonly<{ state: SeasonState; startsOn: string; endsOn: string }>;
  /** The dates a check-in from the person is taken for now, oldest first (streak.ts openDaysOf). */
  checkInDays: readonly string[];
  dry: Readonly<{
    doing: boolean;
    today: DryDay | null;
    yesterday: (DryDay & Readonly<{ open: boolean }>) | null;
    streak: Streak;
    seasonDays: number;
  }>;
  week: Readonly<{
    number: number;
    startsOn: string;
    endsOn: string;
    score: number;
    outOf: number;
    sessions: Readonly<{ done: number; target: number; met: boolean }>;
    /** `source` is where the day's session came from, null on a day with none. */
    days: readonly Readonly<{ date: string; dry: DryStatus; session: boolean; source: CheckInSource | null }>[];
  }> | null;
  group: Readonly<{
    people: number;
    sessions: Bar;
    dryDays: Bar;
    forfeit: string | null;
    /** `trained` is null for another member who does not share check-ins. */
    trainedToday: readonly Readonly<{ memberId: string; displayName: string; you: boolean; trained: boolean | null }>[];
  }>;
}>;

export type DayView = Readonly<{
  date: string;
  dry: DryStatus;
  session: Readonly<{ type: string; minutes: number; source: string }> | null;
}>;

/** A member the caller is not: a bug in the caller (the route reads the caller's own group). */
export class NotAMember extends Error {
  constructor() {
    super('The person is not a current member of the group.');
    this.name = 'NotAMember';
  }
}

function dryDayOf(person: PersonRecord, date: string): DryDay {
  const answer = person.dry.get(date);
  return { date, answer: answer?.answer ?? null, answeredAt: answer?.answeredAt.toISOString() ?? null };
}

/** A day the person is asked about: one of their days (streak.ts isAskedDay), in a week they are
 * doing dry days. */
function asked(viewer: PersonSeason, seasons: DaySeasons, date: string, local: LocalNow): boolean {
  return isAskedDay(seasons, viewer.joinedOn, date, local) && targetsIn(viewer.person.targets, mondayOf(date)).dry;
}

function dryOf(viewer: PersonSeason, seasons: DaySeasons, local: LocalNow, monday: string): TodayView['dry'] {
  const yesterday = addDays(local.date, -1);
  const { season } = seasons;
  return {
    doing: targetsIn(viewer.person.targets, monday).dry,
    today: asked(viewer, seasons, local.date, local) ? dryDayOf(viewer.person, local.date) : null,
    yesterday: asked(viewer, seasons, yesterday, local)
      ? { ...dryDayOf(viewer.person, yesterday), open: dayStateOf(yesterday, local) === 'open' }
      : null,
    streak: streakOf(viewer.person, season, viewer.joinedOn, local),
    seasonDays: seasonDryDaysOf(viewer.person, season),
  };
}

function weekOf(viewer: PersonSeason, week: Week, local: LocalNow): TodayView['week'] {
  const score = viewer.weeks.get(week.number);
  if (score === undefined) return null;
  return {
    number: week.number,
    startsOn: week.startsOn,
    endsOn: week.endsOn,
    score: score.score,
    outOf: score.outOf,
    sessions: score.sessions,
    days: score.dates.map((date) => ({
      date,
      dry: dryStatusOf(viewer.person, date, score.doingDry, local),
      session: viewer.person.checkIns.has(date),
      source: viewer.person.checkIns.get(date)?.source ?? null,
    })),
  };
}

export function todayOf(input: GroupInput, viewerMemberId: string): TodayView {
  const group = groupSeasonOf(input);
  const viewer = group.people.find((person) => person.person.memberId === viewerMemberId);
  if (viewer === undefined) throw new NotAMember();
  const { local } = group;
  const today = inSeason(input.season, local.date) ? local.date : null;
  const seasons: DaySeasons = { season: input.season, previous: input.previous ?? null };
  return {
    date: local.date,
    season: { state: group.state, startsOn: input.season.startsOn, endsOn: input.season.endsOn },
    checkInDays: openDaysOf(seasons, viewer.joinedOn, local),
    dry: dryOf(viewer, seasons, local, group.current?.monday ?? mondayOf(local.date)),
    week: group.current === null ? null : weekOf(viewer, group.current, local),
    group: {
      people: group.people.length,
      ...barsOf(group, input.season),
      forfeit: input.season.forfeit,
      trainedToday: group.people.map(({ person }) => {
        const you = person.memberId === viewerMemberId;
        const shown = you || sharesOf(person).checkIns;
        return {
          memberId: person.memberId,
          displayName: person.displayName,
          you,
          trained: shown ? today !== null && person.checkIns.has(today) : null,
        };
      }),
    },
  };
}

/** The person's own days from `from` to `to`: their days in the season, each as it stands. */
export function daysOf(
  person: PersonRecord,
  season: SeasonDates,
  zone: string,
  now: Date,
  range: Readonly<{ from: string; to: string }>,
): DayView[] {
  const local = localNowOf(now, zone);
  const first = [range.from, season.startsOn, joinedOnOf(person, zone)].reduce((a, b) => (a > b ? a : b));
  const last = range.to < season.endsOn ? range.to : season.endsOn;
  return datesFrom(first, last).map((date) => {
    const checkIn = person.checkIns.get(date);
    return {
      date,
      dry: dryStatusOf(person, date, targetsIn(person.targets, mondayOf(date)).dry, local),
      session: checkIn === undefined ? null : { type: checkIn.type, minutes: checkIn.minutes, source: checkIn.source },
    };
  });
}
