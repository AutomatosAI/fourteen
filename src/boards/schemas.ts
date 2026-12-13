// What GET /v1/boards answers (docs/api.md, The week score, the boards and the crown), parsed with
// zod at the boundary. Every rank, score, crown and total on the Boards place is the server's: the
// app orders nothing and counts nothing (R6). Another member is named by the memberId made for
// this group, never a person's product id.

import { z } from 'zod';

import { GROUP_MOST } from '../group/schemas';
import { DaySchema, SeasonStateSchema } from '../today/schemas';

const CountSchema = z.number().int().nonnegative();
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
  week: z.object({
    score: CountSchema,
    outOf: CountSchema,
    sessions: CountSchema,
    dryDays: CountSchema,
  }),
  season: z.object({ score: CountSchema, sessions: CountSchema, dryDays: CountSchema }),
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
