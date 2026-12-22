// The app context the server sends with a group turn: the group's facts in fixed words (words.ts),
// with no figure of any kind (R6, FR-13). Names are the only text not written by the server, and
// every one goes in as quoted data (words.ts nameAsData), never bare.
//
// - For a turn a member starts by mentioning a coach: the week's board as the group sees it, the last
//   event lines (who and what: never minutes or counts), and the banter level.
// - For the Sunday round-up: the week's table as the round_up line keeps it, the week ahead
//   (ahead-facts.ts) and the banter level.
//
// Nothing read from Health Connect is in them, nor anything worked out from it (docs/api.md, "What a
// mentioned coach is given"). `Without` is the week's table worked out without it: a line of the week goes
// in only when it is said both with it and without it, so each is true of the board the group sees
// and none needs what Health Connect gave. When anything was left out, one fixed line says so.
//
// Nothing here reads a person's memories, a private turn, a person's own targets or a number.

import type { Banter } from './banter.js';
import { isAheadLine, type AheadType } from './ahead-data.js';
import { isEveryDayLine, type EveryDayType } from './event-data.js';
import type { EventLine } from './events-store.js';
import { BANTER_WORDS, EVENT_WORDS, FACT_WORDS, ROOM_CONTEXT_HEADING, nameAsData, namesInWords } from './words.js';

/** A row of the week's table as the facts read it. */
export type FactRow = Readonly<{
  displayName: string;
  rank: number;
  score: number;
  holdsCrown: boolean;
  mostImproved: Readonly<{ up: number }> | null;
  metTarget: boolean;
}>;

export type FactTable = Readonly<{
  people: readonly FactRow[];
  bars: Readonly<{ sessions: Readonly<{ onCourse: boolean }>; dryDays: Readonly<{ onCourse: boolean }> }>;
}>;

/** The last event lines a coach in the group is given. */
export const CONTEXT_EVENT_LINES = 10;

const namesOf = (rows: readonly FactRow[]): string[] => rows.map((row) => nameAsData(row.displayName));

function leadWords(table: FactTable): string {
  const leaders = table.people.filter((row) => row.rank === 1 && row.score > 0);
  if (leaders.length === 0) return FACT_WORDS.nobodyScored;
  const names = namesOf(leaders);
  return names.length === 1 ? FACT_WORDS.leads(names[0] ?? '') : FACT_WORDS.shareLead(namesInWords(names));
}

function crownWords(table: FactTable): string {
  const names = namesOf(table.people.filter((row) => row.holdsCrown));
  if (names.length === 0) return FACT_WORDS.noCrown;
  return names.length === 1 ? FACT_WORDS.crown(names[0] ?? '') : FACT_WORDS.shareCrown(namesInWords(names));
}

function targetWords(table: FactTable): string {
  const names = namesOf(table.people.filter((row) => row.metTarget));
  if (names.length === 0) return FACT_WORDS.metNone;
  return names.length === 1 ? FACT_WORDS.metOne(names[0] ?? '') : FACT_WORDS.metMany(namesInWords(names));
}

/** The week's facts in words, in the order the contract names: no figure in any of them. */
export function tableWords(table: FactTable | null): string[] {
  if (table === null) return [FACT_WORDS.noSeason];
  const risers = namesOf(table.people.filter((row) => row.mostImproved !== null));
  return [
    leadWords(table),
    crownWords(table),
    ...(risers.length === 0 ? [] : [FACT_WORDS.rose(namesInWords(risers))]),
    targetWords(table),
    FACT_WORDS.sessionsBar(table.bars.sessions.onCourse),
    FACT_WORDS.dryBar(table.bars.dryDays.onCourse),
  ];
}

function everyDayWords(line: Extract<EventLine, Readonly<{ type: EveryDayType }>>, nameOf: (memberId: string | null) => string): string {
  switch (line.type) {
    case 'book':
      return EVENT_WORDS.book(nameOf(line.memberId), line.data.kind);
    case 'plan':
      return EVENT_WORDS.plan(nameOf(line.memberId));
    case 'challenge_set':
      return EVENT_WORDS.challengeSet;
    case 'challenge_done':
      return line.memberId === null ? EVENT_WORDS.challengeDoneByGroup : EVENT_WORDS.challengeDone(nameOf(line.memberId));
  }
}

/** A line of PRD-004 in words. The goal's lines never reach a coach (chat/audience.ts). */
function aheadWords(line: Extract<EventLine, Readonly<{ type: AheadType }>>, nameOf: (memberId: string | null) => string): string {
  switch (line.type) {
    case 'week_planned':
      return EVENT_WORDS.weekPlanned(nameOf(line.memberId));
    case 'big_night':
      return EVENT_WORDS.bigNight(nameOf(line.memberId), line.data.kind, line.data.date);
    case 'league':
      return EVENT_WORDS.league(nameAsData(line.data.team), nameAsData(line.data.league));
    case 'league_crown':
      return EVENT_WORDS.leagueCrown(line.data.teams.map(nameAsData));
    case 'goal_set':
    case 'goal_reached':
      return '';
  }
}

type FirstLine = Exclude<EventLine, Readonly<{ type: EveryDayType | AheadType }>>;

/** A line of PRD-001's, a season's or a photo in words. */
function firstWords(line: FirstLine, nameOf: (memberId: string | null) => string): string {
  switch (line.type) {
    case 'check_in':
      return EVENT_WORDS.checkIn(nameOf(line.memberId), line.data.type, line.data.source === 'manual');
    case 'pint':
      return EVENT_WORDS.pint(nameOf(line.memberId));
    case 'joined':
      return EVENT_WORDS.joined(nameOf(line.memberId));
    case 'left':
      return EVENT_WORDS.left(nameOf(line.memberId));
    case 'crown':
      return EVENT_WORDS.crown(line.data.holders.map((memberId) => nameOf(memberId)));
    case 'round_up':
      return EVENT_WORDS.roundUp;
    case 'season':
      return EVENT_WORDS.season;
    case 'photo':
      // never reached: audience.ts gives a coach no photo line
      return '';
  }
}

/** One event line in words: who and what, never minutes or counts. */
export function eventWords(line: EventLine, displayNameOf: (memberId: string | null) => string): string {
  const nameOf = (memberId: string | null): string => nameAsData(displayNameOf(memberId));
  if (isEveryDayLine(line)) return everyDayWords(line, nameOf);
  return isAheadLine(line) ? aheadWords(line, nameOf) : firstWords(line, nameOf);
}

/** What was left out for resting on Health Connect. */
export type Without = Readonly<{
  /** The week's table worked out without it; not given when that is the table itself. */
  table?: FactTable | null;
  /** Something else was left out: an event line, or the league's. */
  more?: boolean;
}>;

type WeekWords = Readonly<{ lines: readonly string[]; leftOut: boolean }>;

/** The week's lines that hold with and without what Health Connect gave, and whether any did not. */
function weekWords(table: FactTable | null, without: Without): WeekWords {
  const all = tableWords(table);
  if (without.table === undefined) return { lines: all, leftOut: without.more === true };
  const also = new Set(tableWords(without.table));
  const lines = all.filter((line) => also.has(line));
  return { lines, leftOut: without.more === true || lines.length < all.length };
}

const bullets = (lines: readonly string[]): string[] => lines.map((line) => `- ${line}`);

/** The week under its heading, then the line on what was left out, if anything was. */
const weekPart = ({ lines, leftOut }: WeekWords): string[] => [
  ...(lines.length === 0 ? [] : [FACT_WORDS.weekHeading, ...bullets(lines)]),
  ...(leftOut ? [FACT_WORDS.leftOut] : []),
];

/** The recent events under their heading. With none to give, "nothing has happened" only when that is so. */
function eventsPart(events: readonly string[], leftOut: boolean): string[] {
  if (events.length > 0) return [FACT_WORDS.eventsHeading, ...bullets(events)];
  return leftOut ? [] : [FACT_WORDS.eventsHeading, FACT_WORDS.noEvents];
}

/** The context for a turn a member starts in the group. `lines` are oldest first. */
export function roomContextOf(
  banter: Banter,
  table: FactTable | null,
  lines: readonly EventLine[],
  nameOf: (memberId: string | null) => string,
  without: Without = {},
): string {
  const week = weekWords(table, without);
  const events = lines.map((line) => eventWords(line, nameOf));
  return [ROOM_CONTEXT_HEADING, BANTER_WORDS[banter], ...weekPart(week), ...eventsPart(events, week.leftOut)].join('\n');
}

/** The context for the Sunday round-up. `ahead` are the week ahead's facts, already in words; none is
 * said of a week with nothing in it. */
export function roundUpContextOf(banter: Banter, table: FactTable, ahead: readonly string[] = [], without: Without = {}): string {
  const next = ahead.length === 0 ? [] : [FACT_WORDS.aheadHeading, ...bullets(ahead)];
  return [ROOM_CONTEXT_HEADING, BANTER_WORDS[banter], ...weekPart(weekWords(table, without)), ...next].join('\n');
}
