// What each message between the iPhone and the watch holds (docs/watch-link.md): one schema a kind,
// every field named. A wrist is seen by whoever is beside the person and a watch can be lost, so this
// is the whole of what may cross: the person's own week and group table, their workouts, how far the
// others in a room are, and what was tapped. Never kilos, drinks, money, messages, memories, sleep,
// heart rate, an answer about a dry day other than the one just tapped, or anything of another member
// but a place, an initial, a score and the crown in the table, and an initial, a state, a step and how
// many steps in a room. __tests__/messages-fields.test.ts lists every field and fails on a new one.
// The watch reads the same shapes (targets/watch/Core/Sources/FourteenCore/MessagesBodies.swift).

import { z } from 'zod';

import { GROUP_MOST } from '../group/schemas';
import { charactersOf, isOneLine, isShownLine } from '../lib/typed-names';
import { initialOf } from '../lib/words';
import { CheckInTypeSchema, DaySchema, DryAnswerSchema } from '../today/schemas';
import { PERSON_STATES, STEPS_MOST } from '../together/schemas';
import {
  CrossingPlayerSchema,
  CrossingProgrammeSchema,
  CrossingWorkoutSchema,
  ItemIdSchema,
  whole,
} from './messages-workout';

/** A full week is worth this many: 7 dry days, 5 days trained, 2 for the target (docs/api.md). */
export const WEEK_MOST = 14;
/** The next session or the last workout, and ten from the book (PRD-009 US-907). */
export const WORKOUTS_MOST = 11;
/** The facts the iPhone last handled that a note names: more than the watch ever keeps. */
export const HANDLED_MOST = 64;
const COUNT_MOST = 99;
const TURN_MOST = 1_000_000;
const NAME_MOST = 40;
const MARKS_MOST = 3;

const count = whole(0, COUNT_MOST);
/** An id or a mark: random, so it says nothing (a UUID fits). */
export const RefSchema = z.string().regex(/^[A-Za-z0-9_-]{16,40}$/);
const GroupIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const Refs = (most: number) =>
  z
    .array(RefSchema)
    .max(most)
    .refine((ids) => new Set(ids).size === ids.length, 'each once');

const MARK = /\p{M}/u;
/** One letter with its marks: never a name, however short. */
const isInitial = (text: string) =>
  isShownLine(text) &&
  !MARK.test([...text][0] ?? '') &&
  [...text].slice(1).every((each) => MARK.test(each)) &&
  charactersOf(text) <= 1 + MARKS_MOST;
const InitialSchema = z.string().refine(isInitial, 'one letter');

/** The initial that stands for a member: one letter of their name, or "?" when it has none. */
export function initialToSend(displayName: string): string {
  const [first = '', ...rest] = [...initialOf(displayName)];
  const marks = rest.findIndex((each) => !MARK.test(each));
  const initial = [first, ...(marks === -1 ? rest : rest.slice(0, marks))]
    .slice(0, 1 + MARKS_MOST)
    .join('');
  return isInitial(initial) ? initial : '?';
}

const TableRow = z.object({
  place: whole(1, GROUP_MOST),
  initial: InitialSchema,
  score: whole(0, WEEK_MOST),
  you: z.boolean(),
  crown: z.boolean(),
});

/** Why a workout is on the watch: the programme's next session, the last one done, or the book's. */
export const SHELF_PLACES = ['next', 'last', 'book'] as const;
const ShelfRow = z.object({ id: RefSchema, as: z.enum(SHELF_PLACES) });

export const NoteSchema = z.object({
  /** The iPhone's own date when the note was made: on a later day the watch shows no figure of it. */
  day: DaySchema,
  /** The look picked on the iPhone; one the watch does not know is drawn as the default. */
  look: z.string().regex(/^[a-z][a-z-]{0,39}$/),
  group: z.object({
    id: GroupIdSchema,
    name: z
      .string()
      .refine((name) => charactersOf(name) >= 1 && charactersOf(name) <= NAME_MOST)
      .refine(isOneLine, 'one line'),
  }),
  /** The person's own week, and the lamps: `outOf` of them with `score` lit. Null with no week. */
  week: z.object({ score: whole(0, WEEK_MOST), outOf: whole(0, WEEK_MOST) }).nullable(),
  sessions: z.object({ done: count, target: count }).nullable(),
  /** How many in the group have trained today: a count, never who. */
  trainedToday: whole(0, GROUP_MOST),
  /** The day "Dry today?" asks about; null when there is nothing to ask. Never an answer. */
  askDry: DaySchema.nullable(),
  /** Whether the voice is on in the iPhone's player. Only whether: never what it says. */
  voice: z.boolean(),
  /** The members on the week's score board, in its order. */
  table: z.array(TableRow).max(GROUP_MOST),
  /** The workouts to keep, by their message's id, in order; the watch deletes any other. */
  workouts: z
    .array(ShelfRow)
    .max(WORKOUTS_MOST)
    .refine((rows) => rows.slice(1).every((row) => row.as === 'book'), 'only the first is not')
    .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length, 'each once'),
  /** The facts handled, newest last: the watch forgets each it was keeping. */
  handled: Refs(HANDLED_MOST),
});

export const ClearSchema = z.object({});

/** Whose words a workout is, for the "Written by AI" line; null for a person's own, or not known. */
const WriterSchema = z.enum(['trainer', 'chef', 'app']).nullable();

export const WorkoutThingSchema = z.object({
  itemId: ItemIdSchema,
  type: CheckInTypeSchema,
  writer: WriterSchema,
  programme: CrossingProgrammeSchema,
  workout: CrossingWorkoutSchema,
});

const run = RefSchema;
const turn = whole(1, TURN_MOST);

export const StateSchema = z.object({
  run,
  turn,
  rev: whole(0, TURN_MOST),
  /** Beside the player and never in it, as the three above: said by the device it began on. */
  writer: WriterSchema,
  player: CrossingPlayerSchema,
});

const RoomPerson = z
  .object({
    initial: InitialSchema,
    state: z.enum(PERSON_STATES),
    step: whole(0, STEPS_MOST),
    steps: whole(1, STEPS_MOST),
  })
  .refine((person) => person.step <= person.steps, 'no further than the end');

export const RoomSchema = z.object({
  run,
  /** False while the iPhone has no signal: the watch greys the others' marks. */
  live: z.boolean(),
  /** The others in the room, never the person themself. */
  people: z.array(RoomPerson).max(GROUP_MOST - 1),
});

export const HeldSchema = z.object({ workouts: Refs(WORKOUTS_MOST) });

export const ACTIONS = ['done', 'skip', 'pause', 'resume', 'finish'] as const;
const NAMES_A_STEP: readonly string[] = ['done', 'skip'];

export const ActSchema = z
  .object({ run, action: z.enum(ACTIONS), step: whole(0, STEPS_MOST * 2).nullable() })
  .refine((act) => (act.step !== null) === NAMES_A_STEP.includes(act.action), 'a step for a step');

export const PintSchema = z.object({ group: GroupIdSchema });

export const DrySchema = z.object({ day: DaySchema, answer: DryAnswerSchema });

export const FinishedSchema = z.object({
  run,
  turn,
  /** True when the watch saved it to Apple Health, which is then how it becomes a check-in. */
  saved: z.boolean(),
  player: CrossingPlayerSchema.refine((player) => player.finishedAt !== null, 'finished'),
});

export const RESULTS = [
  'done',
  'late',
  'not_here',
  'signed_out',
  'no_signal',
  'busy',
  'refused',
  'unread',
] as const;
export const AnswerSchema = z.object({ result: z.enum(RESULTS) });
