// The room this phone is in, kept in the encrypted store, so closing the app and opening it again
// comes back to the same room and the same move (PRD-009 US-903). It holds ids and how far the
// person is by number: never the workout, a name or a word anyone wrote. Cleared with everything
// else on leaving the session. A link older than a room lives reads as none. Pure over its schema.

import { z } from 'zod';

import type { Live } from '../session/generation';
import { CheckInTypeSchema } from '../today/schemas';
import { ProgrammeSessionSchema } from '../workouts/player';
import { pastLimits } from './limit';
import { PERSON_STATES } from './schemas';

export const LINK_STORAGE_KEY = 'fourteen.together';
/** A room is deleted a day after it is over, and none runs longer than three hours. */
export const LINK_MOST_MS = 27 * 60 * 60 * 1000;

const Moment = z.number().int().nonnegative();
const SentSchema = z.object({
  state: z.enum(PERSON_STATES).exclude(['in']),
  step: z.number().int().nonnegative(),
});

export const LinkSchema = z.object({
  roomId: z.string().min(1).max(200),
  groupId: z.string().min(1).max(200),
  /** When the phone came into the room. */
  joinedAt: Moment,
  /** The workout the person agreed to put away for this one, by when it began. */
  replaces: Moment.nullable(),
  /** When the player this room started began; null until it has. */
  startedAt: Moment.nullable(),
  /** What the person opened the room with, so their own results are kept as after Start. */
  mine: z
    .object({
      itemId: z.string().min(1).max(200).nullable(),
      type: CheckInTypeSchema,
      programme: ProgrammeSessionSchema.nullable(),
    })
    .nullable(),
  /** How far the person was, the last time it was looked at. */
  last: SentSchema.nullable(),
  /** The server has their end (done or stopped), or the room is gone: nothing more is sent. */
  closed: z.boolean(),
});
export type RoomLink = z.infer<typeof LinkSchema>;

export const KeptLinkSchema = LinkSchema.nullable();

export function newLink(
  input: Readonly<Pick<RoomLink, 'roomId' | 'groupId' | 'replaces' | 'mine'>>,
  now: number,
): RoomLink {
  return { ...input, joinedAt: now, startedAt: null, last: null, closed: false };
}

/** The link while it can still be about a room. */
export function liveLink(link: RoomLink | null, now: number): RoomLink | null {
  return link === null || now - link.joinedAt > LINK_MOST_MS ? null : link;
}

/**
 * A call's answer is kept only while the session it was asked in is still the phone's: one that
 * arrives after the person left writes nothing into the cleared phone. False when nothing was kept.
 * A limit is waited out first (limit.ts).
 */
export async function keptWhileLive<T>(
  live: Live,
  call: () => Promise<T>,
  keep: (answer: T) => void,
): Promise<boolean> {
  const answer = await pastLimits(live, call);
  if (!live()) return false;
  keep(answer);
  return true;
}
