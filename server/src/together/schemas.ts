// Train together (PRD-009 US-903; docs/api.md, "Train together"): what each of its routes takes, and
// what they answer. The app's side of the same shapes is src/together/schemas.ts there; both are held
// to one file of examples, server/contract/together.json. Pure.

import { z } from 'zod';

import { libraryId } from '../book/library-store.js';
import { workoutIn, type Workout } from '../book/content.js';
import { WRITERS } from '../book/store.js';
import { SESSIONS_MAX } from '../programmes/content.js';
import { CHECK_IN_TYPES } from '../scoring/person.js';

/** A room nobody started closes after this. */
export const WAITING_MS = 15 * 60_000;
/** From the start being asked for to the moment everyone begins. */
export const COUNTDOWN_MS = 5000;
/** How long after the start a new person may still join. */
export const JOIN_LATE_MS = 10 * 60_000;
/** The longest a started room lasts. */
export const ROOM_MS = 3 * 3_600_000;
/** How long an ended room is still answered to those who were in it. */
export const OVER_SHOWN_MS = 3_600_000;
/** How long an ended room's rows are kept. */
export const ROOM_KEPT_MS = 24 * 3_600_000;
/** A person's progress is taken at most once in each of these. */
export const PROGRESS_EVERY_MS = 1000;

/** The most moves a workout can have, rounds counted: 3 parts of 10 rounds of 12. */
export const STEPS_MAX = 360;
/** A group's most people. */
const PEOPLE_MAX = 20;
/** The most minutes a person can have taken: the longest a room lasts. */
const MINUTES_MAX = ROOM_MS / 60_000;

export const ROOM_STATES = ['waiting', 'going', 'over'] as const;
export type RoomState = (typeof ROOM_STATES)[number];
export const PERSON_STATES = ['in', 'going', 'paused', 'done', 'stopped'] as const;
export type PersonState = (typeof PERSON_STATES)[number];
/** What a phone may say of its own person: `in` is the server's word. */
export const PROGRESS_STATES = ['going', 'paused', 'done', 'stopped'] as const;

/** Which workout a room is opened with: the server reads it itself, so no workout is ever in a body. */
export const workoutSource = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('library'), id: libraryId }),
  z.strictObject({ type: z.literal('book'), id: z.uuid() }),
  // `session` is its place in the programme's `sessions`, from 0
  z.strictObject({
    type: z.literal('programme'),
    id: z.uuid(),
    session: z
      .number()
      .int()
      .min(0)
      .max(SESSIONS_MAX - 1),
  }),
]);
export type WorkoutSource = z.output<typeof workoutSource>;

export const openBody = z.strictObject({ workout: workoutSource });
export const progressBody = z.strictObject({ state: z.enum(PROGRESS_STATES), step: z.number().int().min(0).max(STEPS_MAX) });
export type Progress = z.output<typeof progressBody>;

/** Moves in the workout, rounds counted: a room's `steps`, as the player counts them (src/workouts/steps.ts there). */
export const stepsOf = (workout: Workout): number => workout.parts.reduce((sum, part) => sum + part.rounds * part.moves.length, 0);

const stamp = z.iso.datetime();
const step = z.number().int().min(0).max(STEPS_MAX);

/** A member as every answer names one (chat/items.ts). */
export const memberRef = z.strictObject({ memberId: z.uuid(), displayName: z.string().min(1), you: z.boolean() });

const person = z
  .strictObject({
    member: memberRef,
    state: z.enum(PERSON_STATES),
    step,
    steps: step.min(1),
    minutes: z.number().int().min(0).max(MINUTES_MAX).nullable(),
  })
  .refine((one) => one.step <= one.steps, { message: 'a step past the last' })
  .refine((one) => (one.minutes !== null) === (one.state === 'done'), { message: 'minutes exactly when done' });

export const togetherView = z
  .strictObject({
    id: z.uuid(),
    state: z.enum(ROOM_STATES),
    by: memberRef.nullable(),
    writer: z.enum(WRITERS).nullable(),
    checkIn: z.enum(CHECK_IN_TYPES).nullable(),
    content: workoutIn(true),
    startsAt: stamp.nullable(),
    now: stamp,
    people: z.array(person).max(PEOPLE_MAX),
  })
  .refine((room) => (room.startsAt === null) === (room.state === 'waiting'), { message: 'startsAt exactly once started' });
export type TogetherView = z.output<typeof togetherView>;

/** POST /v1/together and POST …/join. */
export const togetherAnswer = z.strictObject({ together: togetherView });
/** GET /v1/together/current. */
export const togetherNowAnswer = z.strictObject({ together: togetherView.nullable() });

/** Today's `together`: a room the person is in or could join. */
export const togetherToday = z.strictObject({
  id: z.uuid(),
  by: memberRef.nullable(),
  title: z.string().min(1).max(60),
  state: z.enum(['waiting', 'going']),
});
export type TogetherToday = z.output<typeof togetherToday>;
