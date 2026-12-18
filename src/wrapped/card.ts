// What the picture of the person's week may hold (PRD-004 US-407), as one typed shape, the whole of
// it. The picture leaves the phone for wherever the person shares it, so it holds only what their
// group already sees of them, under their switches now (docs/api.md, What the group sees):
//   the week score      both check-ins and dry days shared
//   sessions, days      check-ins shared
//   dry days, a count   dry days shared, and only for a person doing them
//   the crown, the race both shared and on the score board
//   the group's name    the person leaves "Show the group's name" on
// Never another member's name, line or figure; never which day was dry, a streak, a weight, sleep,
// a heart rate, steps, money or a message. Every figure is the server's, from GET /v1/today and
// GET /v1/boards as the phone holds them; nothing is sent. While the person has stepped back the
// group sees neither switch's figures (seenSwitches), so the picture has none. The boards' figures
// are used only when they are of the same week as Today's. __tests__/card.test.ts lists every
// field and fails on a new one. Pure.

import { z } from 'zod';

import { WEEKS_MOST, type BoardPerson, type Boards } from '../boards/schemas';
import { weekOf } from '../lib/calendar';
import { seenSwitches, type Sharing } from '../sharing/schemas';
import type { Week } from '../today/schemas';

const DAYS_A_WEEK = 7;
/** A race of one week is a dot, not a line: it is drawn from the second week on. */
const RACE_FROM_WEEKS = 2;

const CountSchema = z.number().int().nonnegative();

export const WrappedCardSchema = z
  .object({
    /** The week is done: "My week, wrapped" rather than "My week so far". */
    finished: z.boolean(),
    score: z.object({ score: CountSchema, outOf: CountSchema }).strict().nullable(),
    /** How many sessions, and which days had one, Monday first. */
    sessions: z
      .object({ count: CountSchema, days: z.array(z.boolean()).length(DAYS_A_WEEK) })
      .strict()
      .nullable(),
    /** A count only: never which days. */
    dryDays: CountSchema.nullable(),
    crown: z.boolean(),
    /** The person's own week scores through the season; null for a week with none. */
    race: z.array(CountSchema.nullable()).min(RACE_FROM_WEEKS).max(WEEKS_MOST).nullable(),
    group: z.string().min(1).nullable(),
  })
  .strict();

export type WrappedCard = z.infer<typeof WrappedCardSchema>;

export type WrappedInput = Readonly<{
  week: Week;
  /** Whether the person is doing dry days (Today's own answer). */
  doingDry: boolean;
  /** undefined while the phone holds no boards: the picture then leaves their figures out. */
  boards: Boards | undefined;
  sharing: Sharing;
  finished: boolean;
  groupName: string | undefined;
  /** "Show the group's name", on until the person turns it off. */
  showGroup: boolean;
}>;

/** The person's own row, when the boards are of the same week as Today's. */
function ownRow(boards: Boards | undefined, week: Week): BoardPerson | undefined {
  if (boards?.week?.startsOn !== week.startsOn) return undefined;
  return boards.people.find((person) => person.you);
}

/** The person's own line in the race by week score; null with fewer than two weeks scored. */
function ownRace(boards: Boards | undefined): WrappedCard['race'] {
  const history = boards?.history;
  if (history == null) return null;
  const own = history.people.find((person) => person.you);
  const scores = history.weeks.map(
    (week) => own?.weeks.find((point) => point.week === week.number)?.score ?? null,
  );
  const known = scores.filter((score) => score !== null).length;
  return known < RACE_FROM_WEEKS ? null : scores;
}

function sessionsOf(week: Week): WrappedCard['sessions'] {
  const trained = new Set(week.days.filter((day) => day.session).map((day) => day.date));
  return {
    count: week.sessions.done,
    days: weekOf(week.startsOn).map((date) => trained.has(date)),
  };
}

/** What only a person on the score board has: the crown and their line in the race. */
function boardFigures(
  boards: Boards | undefined,
  row: BoardPerson | undefined,
): Pick<WrappedCard, 'crown' | 'race'> {
  if (row === undefined || !row.onScoreBoard) return { crown: false, race: null };
  return { crown: row.holdsCrown, race: ownRace(boards) };
}

const scoreOf = ({ score, outOf }: Week): WrappedCard['score'] =>
  outOf > 0 ? { score, outOf } : null;

const dryDaysOf = (row: BoardPerson | undefined) => row?.week.dryDays ?? null;

/** The picture's figures, each only while its switch lets the group see it. */
export function wrappedCardOf(input: WrappedInput): WrappedCard {
  const { week, boards } = input;
  const { checkIns, dryDays } = seenSwitches(input.sharing);
  const both = checkIns && dryDays;
  const row = ownRow(boards, week);
  return {
    finished: input.finished,
    score: both ? scoreOf(week) : null,
    sessions: checkIns ? sessionsOf(week) : null,
    dryDays: dryDays && input.doingDry ? dryDaysOf(row) : null,
    ...boardFigures(boards, both ? row : undefined),
    group: input.showGroup && input.groupName ? input.groupName : null,
  };
}

/** Nothing of the week on it: the sheet says so instead of drawing one. */
export function nothingToShow(card: WrappedCard): boolean {
  return card.score === null && card.sessions === null && card.dryDays === null;
}
