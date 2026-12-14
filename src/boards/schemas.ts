// What GET /v1/boards answers (docs/api.md, The week score, the boards and the crown), parsed with
// zod at the boundary. Every rank, score, crown and total on the Boards place is the server's: the
// app orders nothing and counts nothing (R6). Another member is named by the memberId made for
// this group, never a person's product id. A person who does not share a figure (docs/api.md, What
// the group sees) has null for it and, with either switch off, `onScoreBoard` false.

import { z } from 'zod';

import { GROUP_MOST } from '../group/schemas';
import { DaySchema, SeasonStateSchema } from '../today/schemas';

const CountSchema = z.number().int().nonnegative();
/** A figure the person may not share: null when they do not. */
const SharedCountSchema = CountSchema.nullable();
const MemberIdSchema = z.string().min(1);

export const RankedSchema = z.object({
  memberId: MemberIdSchema,
  value: CountSchema,
  rank: z.number().int().positive(),
});
export type Ranked = z.infer<typeof RankedSchema>;

const BoardSchema = z.array(RankedSchema).max(GROUP_MOST);
const BoardSetSchema = z.object({
  score: BoardSchema,
  sessions: BoardSchema,
  dryDays: BoardSchema,
});

export const BoardPersonSchema = z.object({
  memberId: MemberIdSchema,
  displayName: z.string().min(1),
  you: z.boolean(),
  holdsCrown: z.boolean(),
  heldCrownLastWeek: z.boolean(),
  crowns: z.object({ won: CountSchema, shared: CountSchema }),
  mostImproved: z.object({ up: z.number().int().positive() }).nullable(),
  /** false while either of the person's sharing switches is off: no rank, no crown. */
  onScoreBoard: z.boolean(),
  week: z.object({
    score: SharedCountSchema,
    outOf: SharedCountSchema,
    sessions: SharedCountSchema,
    dryDays: SharedCountSchema,
  }),
  season: z.object({
    score: SharedCountSchema,
    sessions: SharedCountSchema,
    dryDays: SharedCountSchema,
  }),
});
export type BoardPerson = z.infer<typeof BoardPersonSchema>;

const MetSchema = z.object({ done: CountSchema, target: CountSchema, met: z.boolean() });

export const CrownSchema = z.object({
  week: z.number().int().positive(),
  holders: z.array(MemberIdSchema).min(1).max(GROUP_MOST),
  score: CountSchema,
});
export type Crown = z.infer<typeof CrownSchema>;

export const EndSchema = z.object({
  lastPlace: z.array(MemberIdSchema).max(GROUP_MOST),
  forfeit: z.string().nullable(),
  sessions: MetSchema,
  dryDays: MetSchema,
});
export type End = z.infer<typeof EndSchema>;

export const BoardsSchema = z.object({
  season: z.object({
    state: SeasonStateSchema,
    startsOn: DaySchema,
    endsOn: DaySchema,
    weeksSoFar: CountSchema,
  }),
  week: z
    .object({
      number: z.number().int().positive(),
      startsOn: DaySchema,
      endsOn: DaySchema,
      final: z.boolean(),
    })
    .nullable(),
  people: z.array(BoardPersonSchema).max(GROUP_MOST),
  boards: z.object({ week: BoardSetSchema, season: BoardSetSchema }),
  crowns: z.array(CrownSchema),
  end: EndSchema.nullable(),
});
export type Boards = z.infer<typeof BoardsSchema>;

export type Period = 'week' | 'season';
export type Measure = keyof z.infer<typeof BoardSetSchema>;
