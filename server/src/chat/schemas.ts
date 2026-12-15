// The request bodies and queries of the coach, memory, chat and pint routes, checked with zod. Every
// object is strict: a field the contract does not name is 400 invalid_request.

import { z } from 'zod';

import { coachSchema } from './coaches.js';
import { PINT_TELLS } from './pint-store.js';
import { altSchema } from '../photos/words.js';

/** A message's text: 1 to 2,000 characters (code points) after trimming; line breaks allowed. */
export const TEXT_MAX_CHARS = 2000;
export const MEMBER_MENTIONS_MAX = 20;
export const PAGE_LIMIT_MAX = 100;
export const PAGE_LIMIT_DEFAULT = 50;

const NUL = '\u0000';

const messageText = z
  .string()
  .transform((value) => value.trim())
  .refine((value) => {
    const chars = [...value].length;
    return chars >= 1 && chars <= TEXT_MAX_CHARS && !value.includes(NUL);
  });

export const turnBody = z.strictObject({ text: messageText });

/** A post's text: as messageText, but empty is allowed when a photo goes with it (refined below). */
const postText = z
  .string()
  .transform((value) => value.trim())
  .refine((value) => [...value].length <= TEXT_MAX_CHARS && !value.includes(NUL));

/** A memory's id as Automatos gives it: letters, digits and '-'. */
export const memoryIdSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);

const MESSAGE_ID = z.string().regex(/^[A-Za-z0-9-]{1,128}$/);
const MEMBER_ID = z.uuid();

const mention = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('coach'), coach: coachSchema }),
  z.strictObject({ type: z.literal('member'), memberId: MEMBER_ID }),
]);
export type MentionBody = z.infer<typeof mention>;

export const postBody = z
  .strictObject({
    text: postText,
    mentions: z.array(mention).max(MEMBER_MENTIONS_MAX + 3).optional(),
    replyTo: MESSAGE_ID.nullable().optional(),
    // a picture for the coaches mentioned (photos/room-picture.ts), and what it shows
    photoId: z.uuid().optional(),
    alt: altSchema,
  })
  .refine(({ text, photoId }) => text.length > 0 || photoId !== undefined)
  .refine(({ mentions = [] }) => {
    const coaches = mentions.flatMap((one) => (one.type === 'coach' ? [one.coach] : []));
    const members = mentions.flatMap((one) => (one.type === 'member' ? [one.memberId] : []));
    return new Set(coaches).size === coaches.length && new Set(members).size === members.length && members.length <= MEMBER_MENTIONS_MAX;
  });
export type PostBody = z.infer<typeof postBody>;

const CURSOR = z.string().min(1).max(4096);
const LIMIT = z
  .string()
  .regex(/^[1-9][0-9]{0,2}$/)
  .transform(Number)
  .refine((value) => value <= PAGE_LIMIT_MAX);

export const chatQuery = z
  .strictObject({ before: CURSOR.optional(), after: CURSOR.optional(), limit: LIMIT.optional() })
  .refine((query) => query.before === undefined || query.after === undefined);

export const pintBody = z.strictObject({ tell: z.enum(PINT_TELLS) });
