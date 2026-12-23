// A workout as it crosses between the iPhone and the watch (docs/watch-link.md): the book's workout
// (src/book/content.ts) and the player's state (src/workouts/player.ts), each with every field that
// crosses named here. A field either of them gains later does not cross until it is named here too,
// and then __tests__/messages-fields.test.ts fails until it is looked at. The kilos of a move are kept
// apart from the player (src/lifted) and are in neither. Pure.

import { z } from 'zod';

import { MoveSchema, PartSchema, partsInOrder, WorkoutSchema } from '../book/content';
import { CheckInTypeSchema } from '../today/schemas';
import { STEPS_MOST } from '../together/schemas';

/** The last moment a Date can hold: a whole number in Swift's Int64 and exact in a JSON number. */
export const MOMENT_MOST = 8_640_000_000_000_000;
/** The highest place in a workout's steps: every move and a rest after each. */
export const STEP_PLACE_MOST = STEPS_MOST * 2;
const ID_MOST = 200;

/** A moment as every message says one: milliseconds since 1970, never a text. */
export const MomentSchema = z.number().int().min(0).max(MOMENT_MOST);
export const whole = (fewest: number, most: number) => z.number().int().min(fewest).max(most);

const CrossingMove = MoveSchema.innerType()
  .pick({ name: true, reps: true, seconds: true, rest: true, note: true })
  .refine((move) => (move.reps === null) !== (move.seconds === null), 'reps or seconds, not both');

const CrossingPart = PartSchema.pick({ part: true, rounds: true }).extend({
  moves: z.array(CrossingMove).min(1).max(12),
});

export const CrossingWorkoutSchema = WorkoutSchema.pick({
  kind: true,
  title: true,
  minutes: true,
  kit: true,
}).extend({
  parts: z.array(CrossingPart).min(1).max(3).refine(partsInOrder, 'parts in order, main there'),
});

export const ItemIdSchema = z.string().min(1).max(ID_MOST).nullable();

export const CrossingProgrammeSchema = z
  .object({
    id: z.string().min(1).max(ID_MOST),
    session: whole(0, 999),
    weeks: whole(1, 99),
  })
  .nullable();

const StepPlace = whole(0, STEP_PLACE_MOST);

export const CrossingPlayerSchema = z.object({
  itemId: ItemIdSchema,
  type: CheckInTypeSchema,
  workout: CrossingWorkoutSchema,
  startedAt: MomentSchema,
  touchedAt: MomentSchema,
  index: StepPlace,
  clock: MomentSchema.nullable(),
  pausedAt: MomentSchema.nullable(),
  pausedMs: MomentSchema,
  finishedAt: MomentSchema.nullable(),
  skipped: z.array(StepPlace).max(STEPS_MOST),
  programme: CrossingProgrammeSchema,
});
export type CrossingPlayer = z.infer<typeof CrossingPlayerSchema>;
