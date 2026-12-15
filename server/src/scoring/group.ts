// A group's season, worked out once for Today and the boards. Pure: the instant (`now`) and the
// group's time zone come in with the season and the current members' records; nothing here reads
// a clock or a database.
//
// Each person is scored for every week begun so far in which they have days. A final week's crown
// is worked out from those scores; the current week's scores stand as the days do. The group's two
// totals are the season's check-in days and dry days of its current members, against the season's
// targets (the owner's, or the proposed ones for the people in the group now).

import { seasonDays, targetsOf } from '../groups/season.js';
import { datesFrom, localNowOf, type LocalNow } from './calendar.js';
import { joinedOnOf, onScoreBoard, personDatesIn, sharesOf, weekScoreOf, type PersonRecord, type WeekScore } from './person.js';
import { crownOf, type Crown, type Entry } from './ranks.js';
import { currentWeekOf, isFinal, seasonStateOf, weeksSoFar, type SeasonDates, type SeasonState, type Week } from './weeks.js';

export type SeasonInput = SeasonDates &
  Readonly<{ forfeit: string | null; sessionsTarget: number | null; dryDaysTarget: number | null }>;

export type GroupInput = Readonly<{
  /** THE current season (groups/current-season.ts). */
  season: SeasonInput;
  /** The season before it, for the morning after its last day (streak.ts); left out: none. */
  previous?: SeasonDates | null;
  zone: string;
  now: Date;
  /** The current members, in the group's order (GET /v1/groups/current). */
  people: readonly PersonRecord[];
}>;

export type PersonSeason = Readonly<{
  person: PersonRecord;
  joinedOn: string;
  /** Week number to score, for the weeks so far in which the person has days. */
  weeks: ReadonlyMap<number, WeekScore>;
  totals: Readonly<{ score: number; sessions: number; dryDays: number }>;
}>;

export type GroupSeason = Readonly<{
  local: LocalNow;
  state: SeasonState;
  weeks: readonly Week[];
  current: Week | null;
  people: readonly PersonSeason[];
  crowns: readonly Crown[];
}>;

export type Bar = Readonly<{ done: number; target: number }>;

function personSeasonOf(person: PersonRecord, weeks: readonly Week[], zone: string): PersonSeason {
  const joinedOn = joinedOnOf(person, zone);
  const scored = weeks.flatMap((week) => {
    const dates = personDatesIn(week, datesFrom(week.startsOn, week.endsOn), joinedOn);
    const score = weekScoreOf(person, week, dates);
    return score === null ? [] : [[week.number, score] as const];
  });
  const totals = scored.reduce(
    (sum, [, score]) => ({
      score: sum.score + score.score,
      sessions: sum.sessions + score.sessions.done,
      dryDays: sum.dryDays + score.dryDays,
    }),
    { score: 0, sessions: 0, dryDays: 0 },
  );
  return { person, joinedOn, weeks: new Map(scored), totals };
}

/** The entries of one week's score board: everybody on the score board with days in it, by their
 * score. A member who does not share both check-ins and dry days is on no score board. */
export function weekEntries(people: readonly PersonSeason[], week: number): Entry[] {
  return people.flatMap(({ person, weeks }) => {
    const score = weeks.get(week);
    if (score === undefined || !onScoreBoard(person)) return [];
    return [{ memberId: person.memberId, displayName: person.displayName, value: score.score }];
  });
}

export function groupSeasonOf(input: GroupInput): GroupSeason {
  const local = localNowOf(input.now, input.zone);
  const weeks = weeksSoFar(input.season, local);
  const people = input.people.map((person) => personSeasonOf(person, weeks, input.zone));
  const crowns = weeks
    .filter((week) => isFinal(week, local))
    .flatMap((week) => {
      const crown = crownOf(week.number, weekEntries(people, week.number));
      return crown === null ? [] : [crown];
    });
  return {
    local,
    state: seasonStateOf(input.season, local.date),
    weeks,
    current: currentWeekOf(input.season, local),
    people,
    crowns,
  };
}

/** The group's two bars: the season's check-in days and dry days so far of the members who share
 * them, against the season's targets (which count every current member). */
export function barsOf(group: GroupSeason, season: SeasonInput): Readonly<{ sessions: Bar; dryDays: Bar }> {
  const days = seasonDays(season.startsOn, season.endsOn) ?? 0;
  const targets = targetsOf(
    { sessions: season.sessionsTarget, dryDays: season.dryDaysTarget },
    group.people.length,
    days,
  );
  const sum = (pick: (person: PersonSeason) => number): number =>
    group.people.reduce((total, person) => total + pick(person), 0);
  return {
    sessions: {
      done: sum((person) => (sharesOf(person.person).checkIns ? person.totals.sessions : 0)),
      target: targets.sessions.value,
    },
    dryDays: {
      done: sum((person) => (sharesOf(person.person).dryDays ? person.totals.dryDays : 0)),
      target: targets.dryDays.value,
    },
  };
}

/** The latest final week, or null when none is final yet. */
export function lastFinalWeek(group: GroupSeason): Week | null {
  return group.weeks.filter((week) => isFinal(week, group.local)).at(-1) ?? null;
}
