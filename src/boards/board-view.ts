// What a board shows (C-12; US-110), from the server's boards: each row in the server's order with
// its rank as the server ranks it (equal values share one: 1, 1, 3), the person's name, the crown in
// words, most improved on the Week board, and the person's own row, pinned to the foot when the
// board is long and that row is off screen. Under the ranked rows, the people who do not share
// that board's figure (off the score board, its figure null): "Not sharing", in the order the
// server lists people. The app orders nothing and counts nothing (R6). Pure.

import { isWholeMonth, longDate, monthName } from '../lib/calendar';
import type { BoardPerson, Boards, Measure, Period } from './schemas';
import { BOARDS_COPY } from './strings';

/** A board longer than this pins the person's own row while it is off screen (C-12 board of 20). */
export const PIN_AFTER = 5;

export type CrownBadge = 'holds' | 'kept' | 'heldLast' | null;

export type BoardRow = Readonly<{
  memberId: string;
  name: string;
  you: boolean;
  rank: number;
  value: number;
  crown: CrownBadge;
  /** The season's crowns in words, on the Season board; null for none. */
  crowns: string | null;
  /** "Up 5", on the Week board; null for none. */
  improved: string | null;
  /** The value as drawn when it is not a count: the weight board's "−1.6%". */
  shown?: string;
}>;

export const MEASURE_WORDS: Readonly<Record<Measure, string>> = Object.freeze({
  score: BOARDS_COPY.score,
  sessions: BOARDS_COPY.sessions,
  dryDays: BOARDS_COPY.dryDays,
});

/** The crown in words: kept (held last week too), holds, or held it last week (Week board only). */
export function crownBadge(person: BoardPerson, period: Period): CrownBadge {
  if (person.holdsCrown) return period === 'week' && person.heldCrownLastWeek ? 'kept' : 'holds';
  return period === 'week' && person.heldCrownLastWeek ? 'heldLast' : null;
}

/** A person's crowns, never added together; null for none. */
export function crownWords(crowns: BoardPerson['crowns']): string | null {
  if (crowns.won > 0 && crowns.shared > 0) return BOARDS_COPY.crownsBoth(crowns.won, crowns.shared);
  if (crowns.won > 0) return BOARDS_COPY.crownsWon(crowns.won);
  return crowns.shared > 0 ? BOARDS_COPY.crownsShared(crowns.shared) : null;
}

export const CROWN_WORDS: Readonly<Record<Exclude<CrownBadge, null>, string>> = Object.freeze({
  holds: BOARDS_COPY.holdsCrown,
  kept: BOARDS_COPY.keptCrown,
  heldLast: BOARDS_COPY.heldLastWeek,
});

/** The board's rows, in the server's order; an entry naming no listed person is left out. */
export function rowsOf(boards: Boards, period: Period, measure: Measure): readonly BoardRow[] {
  const people = new Map(boards.people.map((person) => [person.memberId, person]));
  return boards.boards[period][measure].flatMap((entry) => {
    const person = people.get(entry.memberId);
    if (person === undefined) return [];
    return [
      {
        memberId: entry.memberId,
        name: person.displayName,
        you: person.you,
        rank: entry.rank,
        value: entry.value,
        crown: crownBadge(person, period),
        crowns: period === 'season' ? crownWords(person.crowns) : null,
        improved:
          period === 'week' && person.mostImproved ? BOARDS_COPY.up(person.mostImproved.up) : null,
      },
    ];
  });
}

/** Someone who does not share a board's figure, drawn under its ranked rows. */
export type NotSharingRow = Readonly<{ memberId: string; name: string; you: boolean }>;

function figureOf(person: BoardPerson, period: Period, measure: Measure): number | null {
  return person[period][measure];
}

/**
 * The people off this board because they do not share its figure: off the score board, with the
 * figure null, and not ranked on it; in the server's order of people.
 */
export function notSharingRows(
  boards: Boards,
  period: Period,
  measure: Measure,
): readonly NotSharingRow[] {
  const ranked = new Set(boards.boards[period][measure].map((entry) => entry.memberId));
  return boards.people
    .filter((person) => person.onScoreBoard === false && !ranked.has(person.memberId))
    .filter((person) => figureOf(person, period, measure) === null)
    .map((person) => ({ memberId: person.memberId, name: person.displayName, you: person.you }));
}

/** What VoiceOver and TalkBack hear for a person who does not share: "Bob, Not sharing". */
export function notSharingLabel(row: NotSharingRow): string {
  return [row.name, ...(row.you ? [BOARDS_COPY.you] : []), BOARDS_COPY.notSharing].join(', ');
}

/** The out-of number when everyone on the Week board has the same one, else null. */
function sharedOutOf(boards: Boards, rows: readonly BoardRow[]): number | null {
  const outOfs = new Set(
    rows.map((row) => boards.people.find((person) => person.memberId === row.memberId)?.week.outOf),
  );
  const [only] = [...outOfs];
  return outOfs.size === 1 && typeof only === 'number' && only > 0 ? only : null;
}

/** The line over the board: "Week 3 · out of 14", "Week 3 · sessions", "January so far · 3 weeks". */
export function boardLine(boards: Boards, period: Period, measure: Measure): string {
  if (period === 'season') {
    const weeks = boards.season.weeksSoFar;
    return isWholeMonth(boards.season)
      ? BOARDS_COPY.monthSoFar(monthName(boards.season.startsOn), weeks)
      : BOARDS_COPY.seasonSoFar(weeks);
  }
  const number = boards.week?.number ?? 0;
  const outOf = measure === 'score' ? sharedOutOf(boards, rowsOf(boards, period, measure)) : null;
  return outOf === null
    ? BOARDS_COPY.weekMeasure(number, MEASURE_WORDS[measure])
    : BOARDS_COPY.weekOutOf(number, outOf);
}

/** What the board says when the person is not on it, or it is empty; null when they are on it. */
export function boardNote(
  boards: Boards,
  rows: readonly BoardRow[],
  measure: Measure,
): string | null {
  if (boards.week === null && boards.season.state === 'before') {
    return BOARDS_COPY.beforeSeason(longDate(boards.season.startsOn));
  }
  if (rows.some((row) => row.you)) return null;
  // a figure the person does not share is null for the week and the season alike
  const you = boards.people.find((person) => person.you);
  if (you?.onScoreBoard === false && figureOf(you, 'week', measure) === null) {
    return BOARDS_COPY.youNotSharing;
  }
  if (rows.length === 0) return BOARDS_COPY.empty;
  return measure === 'dryDays' ? BOARDS_COPY.notDoingDry : BOARDS_COPY.notOnBoard;
}

/** The person's own row, pinned at the foot while it is off screen on a long board; else null. */
export function pinnedRow(
  rows: readonly BoardRow[],
  onScreen: ReadonlySet<string>,
): BoardRow | null {
  if (rows.length <= PIN_AFTER) return null;
  const mine = rows.find((row) => row.you);
  return mine === undefined || onScreen.has(mine.memberId) ? null : mine;
}

/** What VoiceOver and TalkBack hear for a row: its rank, name, crown, notes and value. */
export function rowLabel(row: BoardRow): string {
  const notes = [
    row.you ? BOARDS_COPY.you : null,
    row.crown === null ? null : CROWN_WORDS[row.crown],
    row.crowns,
    row.improved === null ? null : `${BOARDS_COPY.mostImproved}, ${row.improved}`,
  ].filter((note): note is string => note !== null);
  return BOARDS_COPY.rowLabel(row.rank, row.name, row.shown ?? row.value, notes);
}
