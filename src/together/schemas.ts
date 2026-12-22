// Training together (docs/api.md, "Train together"): what the app sends and what the server answers,
// read with zod. The server's side of the same shapes is server/src/together/schemas.ts; both are held
// to one file of examples, server/contract/together.json. The workout's words may be a coach's or
// another member's, so they go through the safety gate as they are parsed (src/book/screen-content.ts):
// a workout held back leaves the room with no content, and none of its words is kept past this file.

import { z } from 'zod';

import { TITLE_MOST, WorkoutSchema } from '../book/content';
import { screenedContent, screenedLine } from '../book/screen-content';
import { MemberRefSchema } from '../group/member-ref';
import { GROUP_MOST } from '../group/schemas';
import { charactersOf, isShownLine } from '../lib/typed-names';

/** The most moves a workout can have, rounds counted: 3 parts of 10 rounds of 12. */
export const STEPS_MOST = 360;
/** The most minutes a person can have taken: the longest a room lasts. */
const MINUTES_MOST = 180;
const ID_MOST = 200;

/** A check-in's kinds, as src/today/schemas.ts names them: said here so Today can read this file. */
const CHECK_INS = [
  'strength',
  'run',
  'walk',
  'cycle',
  'swim',
  'hiit',
  'yoga',
  'sport',
  'other',
] as const;

const Id = z.string().min(1).max(ID_MOST);
const Stamp = z.string().datetime({ offset: true });
const Step = z.number().int().min(0).max(STEPS_MOST);

/** Which workout a room is opened with; `session` is its place in the programme, from 0. */
export type WorkoutSource =
  | Readonly<{ type: 'library'; id: string }>
  | Readonly<{ type: 'book'; id: string }>
  | Readonly<{ type: 'programme'; id: string; session: number }>;

export const PERSON_STATES = ['in', 'going', 'paused', 'done', 'stopped'] as const;
export type PersonState = (typeof PERSON_STATES)[number];

/** What a phone says of its own person: `in` is the server's word. */
export type Progress = Readonly<{ state: Exclude<PersonState, 'in'>; step: number }>;

const PersonSchema = z.object({
  member: MemberRefSchema,
  state: z.enum(PERSON_STATES),
  /** The move they are on, rounds counted, from 1; 0 before the first. */
  step: Step,
  steps: Step.min(1),
  /** Whole minutes they took; null unless they finished. */
  minutes: z.number().int().min(0).max(MINUTES_MOST).nullable(),
});
export type RoomPerson = z.infer<typeof PersonSchema>;

const RawRoomSchema = z.object({
  id: Id,
  state: z.enum(['waiting', 'going', 'over']),
  /** Who opened it; null once their account is gone. Only they can start it. */
  by: MemberRefSchema.nullable(),
  /** The coach whose words the workout is, for the caption; null for a person's own. */
  writer: z.enum(['trainer', 'chef', 'app']).nullable().catch(null),
  /** The kind of check-in its finish offers first; null leaves it to the person. */
  checkIn: z.enum(CHECK_INS).nullable().catch(null),
  content: WorkoutSchema,
  startsAt: Stamp.nullable(),
  /** The server's clock as it answered: the phone counts from it, never from its own. */
  now: Stamp,
  people: z.array(PersonSchema).max(GROUP_MOST),
});

/** A room; `content` is null when the safety gate holds its workout back. */
export const RoomSchema = RawRoomSchema.transform((room) => ({
  ...room,
  content: screenedContent(room.content),
}));
export type Room = z.infer<typeof RoomSchema>;

/** `{ together }` of opening and joining. */
export const RoomAnswerSchema = z.object({ together: RoomSchema });
/** `{ together }` of the group's room now: null when there is none. */
export const RoomNowSchema = z.object({ together: RoomSchema.nullable() });

/**
 * A workout's title where only the title is sent (Today, the chat's line): null when it is held back,
 * longer than a title may be, or not a line to show.
 */
export const RoomTitleSchema = z
  .string()
  .transform((title) =>
    charactersOf(title) <= TITLE_MOST && isShownLine(title) ? screenedLine(title) : null,
  );

/** Today's `together`: a room the person is in or could join. */
export const TogetherTodaySchema = z.object({
  id: Id,
  by: MemberRefSchema.nullable(),
  title: RoomTitleSchema,
  state: z.enum(['waiting', 'going']),
});
export type TogetherToday = z.infer<typeof TogetherTodaySchema>;
