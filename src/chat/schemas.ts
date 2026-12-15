// The group chat's answers (docs/api.md, The group chat), read with zod. An item this version
// cannot read (a new event type, a broken field) is dropped, never the whole page. A coach's words
// are screened as they are parsed (src/safety/screen.ts screenReply, whole: the message is
// complete): one that trips keeps no text at all and is marked held, so no unscreened coach text
// exists past this file, in memory or in the persisted cache. A photo (US-209) is named, never
// sent: its id, its words and its size (PhotoRefSchema); a field a server before photos leaves out
// reads as no photo.

import { z } from 'zod';

import { CoachSchema } from '../coaches/coaches';
import { CAPTION_MOST, PhotoRefSchema } from '../photos/schemas';
import { screenReply } from '../safety/screen';
import { CheckInTypeSchema } from '../today/schemas';

const ID_MOST = 200;
const TEXT_MOST = 20_000;
const NAME_MOST = 200;
const PEOPLE_MOST = 20;
/** A page holds at most 100 (docs/api.md `limit`); a poll that says `more` asks again. */
const ITEMS_MOST = 100;
/** The ids a poll names as taken back: bounded, so a broken answer cannot grow without end. */
const GONE_MOST = 1_000;

const Id = z.string().min(1).max(ID_MOST);
const Stamp = z.string().datetime({ offset: true });
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Count = z.number().int().nonnegative();
/** A photo on a line, a check-in or a message; null when there is none or it cannot be read. */
const MaybePhoto = PhotoRefSchema.nullable().optional().catch(null);

export const MemberRefSchema = z.object({
  memberId: Id,
  displayName: z.string().min(1).max(NAME_MOST),
  you: z.boolean(),
});
export type MemberRef = z.infer<typeof MemberRefSchema>;

const AuthorSchema = z
  .discriminatedUnion('type', [
    MemberRefSchema.extend({ type: z.literal('member') }),
    z.object({ type: z.literal('coach'), coach: CoachSchema, ai: z.literal(true) }),
  ])
  .nullable()
  .catch(null);

export const MentionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('coach'), coach: CoachSchema }),
  z.object({ type: z.literal('member'), memberId: Id }),
]);
export type Mention = z.infer<typeof MentionSchema>;

const RawMessageSchema = z.object({
  kind: z.literal('message'),
  id: Id,
  author: AuthorSchema,
  text: z.string().max(TEXT_MOST).nullable(),
  removed: z.boolean(),
  failed: z.boolean(),
  mentions: z
    .array(MentionSchema)
    .max(PEOPLE_MOST + 3)
    .catch([]),
  replyTo: Id.nullable().optional().catch(null),
  /** The quoted message is by someone the reader blocked: the quote shows as hidden (Block). */
  replyHidden: z.boolean().optional().catch(false),
  /** The picture sent with the message (to a coach, US-209); null for none. */
  photo: MaybePhoto,
  /** The message had a picture its owner has since deleted. */
  photoGone: z.boolean().optional().catch(false),
  createdAt: Stamp,
});

/** A message as the app holds it: a coach's words screened, or held back with none kept. */
export const MessageSchema = RawMessageSchema.transform((message) => {
  if (message.author?.type !== 'coach' || message.text === null) {
    return { ...message, held: false };
  }
  const screened = screenReply(message.text, true);
  return { ...message, text: screened.held ? null : screened.shown, held: screened.held };
});
export type Message = z.infer<typeof MessageSchema>;

const Event = <T extends string, D extends z.ZodTypeAny>(type: T, data: D) =>
  z.object({ kind: z.literal('event'), id: Id, type: z.literal(type), data, createdAt: Stamp });

export const RoundUpPersonSchema = z.object({
  member: MemberRefSchema,
  rank: z.number().int().min(1),
  score: Count,
  outOf: Count,
  sessions: Count,
  dryDays: Count,
  holdsCrown: z.boolean(),
  mostImproved: z.object({ up: Count }).nullable().optional().catch(null),
  metTarget: z.boolean(),
});
export type RoundUpPerson = z.infer<typeof RoundUpPersonSchema>;

const BarSchema = z.object({ done: Count, target: Count, onCourse: z.boolean() });

export const RoundUpSchema = z.object({
  week: z.object({ number: z.number().int().min(1), startsOn: Day, endsOn: Day }),
  people: z.array(RoundUpPersonSchema).max(PEOPLE_MOST),
  bars: z.object({ sessions: BarSchema, dryDays: BarSchema }),
});
export type RoundUp = z.infer<typeof RoundUpSchema>;

export const EventSchema = z.discriminatedUnion('type', [
  Event(
    'check_in',
    z.object({
      member: MemberRefSchema,
      type: CheckInTypeSchema.catch('other'),
      minutes: Count,
      source: z.enum(['health', 'manual']),
      photo: MaybePhoto,
    }),
  ),
  Event(
    'photo',
    z.object({
      member: MemberRefSchema,
      photo: PhotoRefSchema,
      caption: z.string().max(CAPTION_MOST).nullable().optional().catch(null),
    }),
  ),
  Event('pint', z.object({ member: MemberRefSchema })),
  Event('joined', z.object({ member: MemberRefSchema })),
  Event('left', z.object({ member: MemberRefSchema })),
  Event(
    'crown',
    z.object({ week: z.number().int().min(1), holders: z.array(MemberRefSchema).max(PEOPLE_MOST) }),
  ),
  Event('round_up', RoundUpSchema),
]);
export type ChatEvent = z.infer<typeof EventSchema>;

export type ChatItem = Message | ChatEvent;

/** One item, or null for one this version cannot read. */
export function itemOf(value: unknown): ChatItem | null {
  const message = MessageSchema.safeParse(value);
  if (message.success) return message.data;
  const event = EventSchema.safeParse(value);
  return event.success ? event.data : null;
}

const ItemsSchema = z
  .array(z.unknown())
  .max(ITEMS_MOST)
  .transform((values) => values.map(itemOf).filter((item): item is ChatItem => item !== null));

export const PageSchema = z.object({
  items: ItemsSchema,
  before: z.string().min(1).nullable(),
  after: z.string().min(1).nullable(),
  more: z.boolean(),
  messages: z.enum(['ok', 'missing']).catch('ok'),
  /** A poll's taken-back event lines; [] when absent. */
  gone: z.array(Id).max(GONE_MOST).default([]).catch([]),
});
export type Page = z.infer<typeof PageSchema>;

/** POST's 201: the person's message as the timeline shows it. */
export const PostedSchema = z.object({ item: MessageSchema });
