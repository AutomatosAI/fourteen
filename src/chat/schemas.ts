// The group chat's answers (docs/api.md, The group chat), read with zod. An item this version
// cannot read (a new event type, a broken field) is dropped, never the whole page. Every-day
// lines (PRD-002): `challenge_set`, `challenge_done`, `plan` and `book` (its title screened as a
// coach's words are, since a coach may have written it), each with its `cheers` when it takes them; and PRD-004's
// `week_planned` and `big_night`; and PRD-009's `together` and `dinners_shared`. A coach's words
// are screened as they are parsed (src/safety/screen.ts screenReply, whole: the message is
// complete): one that trips keeps no text at all and is marked held, so no unscreened coach text
// exists past this file, in memory or in the persisted cache. A photo (US-209) is named, never
// sent: its id, its words and its size (PhotoRefSchema); a field a server before photos leaves out
// reads as no photo.
// A coach this build does not know (one the server added after it, PRD-003 US-304) is harmless:
// its message reads as a coach's with no name (`coach: null`, drawn as "A coach") and its words are
// screened as any coach's; a mention of it is dropped and the others kept. A message with no
// author (an erased writer, or an agent that is none of the coaches) is screened too, so no words
// but a member's pass this file unscreened.

import { z } from 'zod';

import { SentKindSchema } from '../big-nights/kinds';
import { screenedLine } from '../book/screen-content';
import { CheersSchema } from '../cheers/schemas';
import { COACHES, CoachSchema, coachOf } from '../coaches/coaches';
import { MemberRefSchema, type MemberRef } from '../group/member-ref';
import { TEAMS_MOST } from '../league/schemas';
import { CAPTION_MOST, PhotoRefSchema } from '../photos/schemas';
import { screenReply } from '../safety/screen';
import { TITLE_MOST } from '../book/content';
import { charactersOf, isShownLine } from '../lib/typed-names';
import { RoomTitleSchema } from '../together/schemas';
import { ChallengeKindSchema, CheckInTypeSchema, PlanPartSchema } from '../today/schemas';

const ID_MOST = 200;
const TEXT_MOST = 20_000;
const PEOPLE_MOST = 20;
const NAME_MOST = 200;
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

export { MemberRefSchema, type MemberRef };

/** A coach's name as sent: one this build knows, else null (never failing the message). */
const CoachName = z.string().max(ID_MOST).transform(coachOf);

const AuthorSchema = z
  .discriminatedUnion('type', [
    MemberRefSchema.extend({ type: z.literal('member') }),
    z.object({ type: z.literal('coach'), coach: CoachName, ai: z.literal(true) }),
  ])
  .nullable()
  .catch(null);

export const MentionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('coach'), coach: CoachSchema }),
  z.object({ type: z.literal('member'), memberId: Id }),
]);
export type Mention = z.infer<typeof MentionSchema>;

/** A message's mentions: each one this build can read, the rest (a coach it does not know) dropped. */
const MentionsSchema = z
  .array(z.unknown())
  .max(PEOPLE_MOST + COACHES.length)
  .transform((values) =>
    values.flatMap((value) => {
      const read = MentionSchema.safeParse(value);
      return read.success ? [read.data] : [];
    }),
  )
  .catch([]);

const RawMessageSchema = z.object({
  kind: z.literal('message'),
  id: Id,
  author: AuthorSchema,
  text: z.string().max(TEXT_MOST).nullable(),
  removed: z.boolean(),
  failed: z.boolean(),
  mentions: MentionsSchema,
  replyTo: Id.nullable().optional().catch(null),
  /** The quoted message is by someone the reader blocked: the quote shows as hidden (Block). */
  replyHidden: z.boolean().optional().catch(false),
  /** The picture sent with the message (to a coach, US-209); null for none. */
  photo: MaybePhoto,
  /** The message had a picture its owner has since deleted. */
  photoGone: z.boolean().optional().catch(false),
  createdAt: Stamp,
});

/**
 * A message as the app holds it: a coach's words (and any with no author) screened, or held back
 * with none kept.
 */
export const MessageSchema = RawMessageSchema.transform((message) => {
  if (message.author?.type === 'member' || message.text === null) {
    return { ...message, held: false };
  }
  const screened = screenReply(message.text, true);
  return { ...message, text: screened.held ? null : screened.shown, held: screened.held };
});
export type Message = z.infer<typeof MessageSchema>;

/** A line's cheers (US-207): absent or broken reads as none. */
const LineCheers = CheersSchema.nullable().optional().catch(null);

const Event = <T extends string, D extends z.ZodTypeAny>(type: T, data: D) =>
  z.object({
    kind: z.literal('event'),
    id: Id,
    type: z.literal(type),
    data,
    createdAt: Stamp,
    cheers: LineCheers,
  });

/**
 * A book line's title, screened (US-121): null when it is held back, longer than a title may be
 * (TITLE_MOST, the contract's 60), or not a line to show (isShownLine).
 */
const BookTitle = z
  .string()
  .max(TEXT_MOST)
  .transform((title) =>
    charactersOf(title) <= TITLE_MOST && isShownLine(title) ? screenedLine(title) : null,
  );

/** A league's or a team's name, or a goal's title, read as a member's name is (src/group/member-ref.ts). */
const SharedName = z.string().min(1).max(NAME_MOST);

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
  Event('challenge_set', z.object({ kind: ChallengeKindSchema })),
  Event(
    'challenge_done',
    z.object({ member: MemberRefSchema.nullable(), kind: ChallengeKindSchema }),
  ),
  Event(
    'plan',
    z.object({
      member: MemberRefSchema,
      date: Day,
      part: PlanPartSchema,
      type: CheckInTypeSchema.nullable().catch(null),
    }),
  ),
  Event(
    'book',
    z.object({
      member: MemberRefSchema,
      kind: z.enum(['workout', 'recipe']),
      title: BookTitle,
      itemId: Id,
    }),
  ),
  /** A season the owner added has begun. An older build drops a line it cannot read (itemOf). */
  Event('season', z.object({ startsOn: Day, endsOn: Day })),
  // PRD-004: a week planned (never how many days of it), and a big night told to this group
  Event('week_planned', z.object({ member: MemberRefSchema, week: Day })),
  Event('big_night', z.object({ member: MemberRefSchema, date: Day, kind: SentKindSchema })),
  /** PRD-004: a team in the league, and a league week's crown. Their names are people's own words. */
  Event('league', z.object({ league: SharedName, team: SharedName })),
  /** The group's goal named, and reached: its title, never an amount. */
  Event('goal_set', z.object({ title: SharedName })),
  Event('goal_reached', z.object({ title: SharedName })),
  /** PRD-009: who finished a workout together, in that order, its title screened as a book line's is. */
  Event(
    'together',
    z.object({ title: RoomTitleSchema, people: z.array(MemberRefSchema).min(2).max(PEOPLE_MOST) }),
  ),
  /** PRD-009: a member shared a week's dinners, named by its Monday. */
  Event('dinners_shared', z.object({ member: MemberRefSchema, week: Day })),
  Event('league_crown', z.object({ week: Day, teams: z.array(SharedName).min(1).max(TEAMS_MOST) })),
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
