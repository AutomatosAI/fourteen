// What GET /v1/boards answers, worked out from the group's season. Pure.
//
// The board week is the current week (the season's last once it has ended). Its boards hold the
// people with days in it, by their score as it stands, their check-in days, and (for those doing
// dry days that week) their dry days. The season's boards hold every current member by their
// totals; the season's dry-days board, those who did dry days in any week so far.
//
// The crown: `holdsCrown` is the latest final week's crown, held for the week that follows; it
// stays with its holders until the next week is final. `heldCrownLastWeek` is the crown of the
// final week before that one. Most improved compares the board week with the week before, from the
// second week on. `end` names the last place once the season has ended and its last week is final.
//
// What a member shares decides the boards they are on: the sessions boards with check-ins shared,
// the dry-days boards with dry days shared, and the score boards (and so the crown, most improved
// and last place) with both. Their row in `people` stays, with null for what they do not share.

import {
  barsOf,
  groupSeasonOf,
  lastFinalWeek,
  weekEntries,
  type GroupInput,
  type GroupSeason,
  type PersonSeason,
} from './group.js';
import { lastPlaceOf, mostImprovedOf, rankedOf, type Crown, type Entry, type Ranked } from './ranks.js';
import { onScoreBoard, sharesOf } from './person.js';
import { isFinal, type SeasonState } from './weeks.js';

type Board = readonly Ranked[];
type Boards = Readonly<{ score: Board; sessions: Board; dryDays: Board }>;
type Met = Readonly<{ done: number; target: number; met: boolean }>;

export type BoardPerson = Readonly<{
  memberId: string;
  displayName: string;
  you: boolean;
  /** False for a member who does not share both check-ins and dry days. */
  onScoreBoard: boolean;
  holdsCrown: boolean;
  heldCrownLastWeek: boolean;
  crowns: Readonly<{ won: number; shared: number }>;
  mostImproved: Readonly<{ up: number }> | null;
  week: Readonly<{ score: number | null; outOf: number | null; sessions: number | null; dryDays: number | null }>;
  season: Readonly<{ score: number | null; sessions: number | null; dryDays: number | null }>;
}>;

export type BoardsView = Readonly<{
  season: Readonly<{ state: SeasonState; startsOn: string; endsOn: string; weeksSoFar: number }>;
  week: Readonly<{ number: number; startsOn: string; endsOn: string; final: boolean }> | null;
  people: readonly BoardPerson[];
  boards: Readonly<{ week: Boards; season: Boards }>;
  crowns: readonly Crown[];
  end: Readonly<{ lastPlace: readonly string[]; forfeit: string | null; sessions: Met; dryDays: Met }> | null;
}>;

const NO_BOARDS: Boards = { score: [], sessions: [], dryDays: [] };
const NO_WEEK = { score: 0, outOf: 0, sessions: 0, dryDays: 0 };

function entriesOf(people: readonly PersonSeason[], value: (person: PersonSeason) => number | null): Entry[] {
  return people.flatMap((person) => {
    const found = value(person);
    return found === null ? [] : [{ memberId: person.person.memberId, displayName: person.person.displayName, value: found }];
  });
}

const scored = (person: PersonSeason): boolean => onScoreBoard(person.person);
const sharesSessions = (person: PersonSeason): boolean => sharesOf(person.person).checkIns;
const sharesDry = (person: PersonSeason): boolean => sharesOf(person.person).dryDays;
/** A figure, or null when the person does not share it. */
const shown = (share: boolean, value: number): number | null => (share ? value : null);

function weekBoards(people: readonly PersonSeason[], week: number): Boards {
  const scoreIn = (person: PersonSeason) => person.weeks.get(week) ?? null;
  return {
    score: rankedOf(entriesOf(people.filter(scored), (person) => scoreIn(person)?.score ?? null)),
    sessions: rankedOf(entriesOf(people.filter(sharesSessions), (person) => scoreIn(person)?.sessions.done ?? null)),
    dryDays: rankedOf(
      entriesOf(people.filter(sharesDry), (person) => {
        const score = scoreIn(person);
        return score?.doingDry === true ? score.dryDays : null;
      }),
    ),
  };
}

function seasonBoards(people: readonly PersonSeason[]): Boards {
  const didDry = (person: PersonSeason): boolean => [...person.weeks.values()].some((score) => score.doingDry);
  return {
    score: rankedOf(entriesOf(people.filter(scored), (person) => person.totals.score)),
    sessions: rankedOf(entriesOf(people.filter(sharesSessions), (person) => person.totals.sessions)),
    dryDays: rankedOf(entriesOf(people.filter(sharesDry), (person) => (didDry(person) ? person.totals.dryDays : null))),
  };
}

function weekRowOf(entry: PersonSeason, week: number | null): BoardPerson['week'] {
  const score = week === null ? undefined : entry.weeks.get(week);
  const figures = score === undefined ? NO_WEEK : { score: score.score, outOf: score.outOf, sessions: score.sessions.done, dryDays: score.dryDays };
  return {
    score: shown(scored(entry), figures.score),
    outOf: shown(scored(entry), figures.outOf),
    sessions: shown(sharesSessions(entry), figures.sessions),
    dryDays: shown(sharesDry(entry), figures.dryDays),
  };
}

function seasonRowOf(entry: PersonSeason): BoardPerson['season'] {
  return {
    score: shown(scored(entry), entry.totals.score),
    sessions: shown(sharesSessions(entry), entry.totals.sessions),
    dryDays: shown(sharesDry(entry), entry.totals.dryDays),
  };
}

type CrownFacts = Readonly<{ crowns: readonly Crown[]; latest: number | null; improved: ReadonlyMap<string, number> }>;

function personOf(entry: PersonSeason, viewer: string, week: number | null, facts: CrownFacts): BoardPerson {
  const id = entry.person.memberId;
  const holders = (number: number | null): readonly string[] =>
    facts.crowns.find((crown) => crown.week === number)?.holders ?? [];
  const mine = facts.crowns.filter((crown) => crown.holders.includes(id));
  const up = facts.improved.get(id);
  return {
    memberId: id,
    displayName: entry.person.displayName,
    you: id === viewer,
    onScoreBoard: scored(entry),
    holdsCrown: holders(facts.latest).includes(id),
    heldCrownLastWeek: facts.latest === null ? false : holders(facts.latest - 1).includes(id),
    crowns: {
      won: mine.filter((crown) => crown.holders.length === 1).length,
      shared: mine.filter((crown) => crown.holders.length > 1).length,
    },
    mostImproved: up === undefined ? null : { up },
    week: weekRowOf(entry, week),
    season: seasonRowOf(entry),
  };
}

function improvedOf(people: readonly PersonSeason[], week: number | null): ReadonlyMap<string, number> {
  if (week === null || week < 2) return new Map();
  const before = new Map(weekEntries(people, week - 1).map((entry) => [entry.memberId, entry.value]));
  return mostImprovedOf(weekEntries(people, week), before);
}

const met = (bar: Readonly<{ done: number; target: number }>): Met => ({ ...bar, met: bar.done >= bar.target });

/** The season's end, once it has ended and its last week is final; null until then. */
function endOf(group: GroupSeason, input: GroupInput): BoardsView['end'] {
  const week = group.current;
  if (group.state !== 'ended' || week === null || !isFinal(week, group.local)) return null;
  const bars = barsOf(group, input.season);
  return {
    lastPlace: lastPlaceOf(entriesOf(group.people.filter(scored), (person) => person.totals.score)),
    forfeit: input.season.forfeit,
    sessions: met(bars.sessions),
    dryDays: met(bars.dryDays),
  };
}

function weekHeaderOf(group: GroupSeason): BoardsView['week'] {
  const week = group.current;
  if (week === null) return null;
  return { number: week.number, startsOn: week.startsOn, endsOn: week.endsOn, final: isFinal(week, group.local) };
}

export function boardsOf(input: GroupInput, viewerMemberId: string): BoardsView {
  const group = groupSeasonOf(input);
  const number = group.current?.number ?? null;
  const facts: CrownFacts = {
    crowns: group.crowns,
    latest: lastFinalWeek(group)?.number ?? null,
    improved: improvedOf(group.people, number),
  };
  return {
    season: { state: group.state, startsOn: input.season.startsOn, endsOn: input.season.endsOn, weeksSoFar: group.weeks.length },
    week: weekHeaderOf(group),
    people: group.people.map((entry) => personOf(entry, viewerMemberId, number, facts)),
    boards: {
      week: number === null ? NO_BOARDS : weekBoards(group.people, number),
      season: number === null ? NO_BOARDS : seasonBoards(group.people),
    },
    crowns: group.crowns,
    end: endOf(group, input),
  };
}
