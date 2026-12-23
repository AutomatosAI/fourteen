// What an event line holds (chat_events.data), by its type, checked with zod on the way in and out.
// Members are held by memberId only: names are read when a line is shown, so a rename shows at once
// and a name is never copied into a line. Never a weight, a place, a route or a heart rate.
//
//   check_in   { type, minutes, source, photo? }   photo: the picture on it (photos/attach.ts)
//   photo      { photo: { id, alt, width, height }, caption }   a photo in the group's chat
//   pint       {}
//   joined     {}
//   left       {}
//   crown      { week, holders: [memberId] }
//   round_up   the week's table (scoring/week-table.ts) by memberId
//   book            { kind, title, itemId }: a member shared a workout or recipe (PRD-002)
//   plan            { date, part, type }: a member is in for a session that day
//   challenge_set   { kind }: the week's challenge (no member)
//   challenge_done  { kind }: a member, or the whole group (no member), did it
//   season     { startsOn, endsOn }: a season the owner added has begun (no member)
//
// `healthConnect` on a check_in, crown, challenge_done or league_crown line says it rests on what was
// read from Health Connect, so no coach is given it (chat/audience.ts); on a round_up line it says the
// table was worked out with some, so its words are held against the week without any whenever the ask
// is sent (chat/round-up.ts). A check_in's `typed` is the type of the typed one it took the place of,
// which a coach is given. Neither is in what an app reads (chat/items.ts).
//
//   PRD-004's lines (the week, big nights, leagues, the goal) are in ahead-data.ts, and PRD-009's (a room
//   trained in together, a group's dinners) in shared-data.ts.

import { z } from 'zod';

import { CHALLENGE_KINDS } from '../challenges/kinds.js';
import { CHECK_IN_SOURCES, CHECK_IN_TYPES } from '../scoring/index.js';
import type { WeekTable } from '../scoring/week-table.js';
import { AHEAD_SCHEMAS, AHEAD_TYPES, HEALTH_CONNECT, type AheadData } from './ahead-data.js';
import { SHARED_SCHEMAS, SHARED_TYPES, type SharedData } from './shared-data.js';

export const EVENT_TYPES = [
  'check_in',
  'pint',
  'joined',
  'left',
  'crown',
  'round_up',
  'book',
  'plan',
  'challenge_set',
  'challenge_done',
  'season',
  'photo',
  ...AHEAD_TYPES,
  ...SHARED_TYPES,
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

const MEMBER_ID = z.string().min(1).max(64);
const COUNT = z.number().int().min(0);

/** A picture as a line holds it: never its person, its group or its bytes. */
export const PhotoRefData = z.strictObject({
  id: z.uuid(),
  alt: z.string().min(1).max(200).nullable(),
  width: z.number().int().min(1).max(4096),
  height: z.number().int().min(1).max(4096),
});

export const CheckInData = z.strictObject({
  type: z.enum(CHECK_IN_TYPES),
  minutes: COUNT,
  source: z.enum(CHECK_IN_SOURCES),
  photo: PhotoRefData.optional(),
  healthConnect: HEALTH_CONNECT,
  typed: z.enum(CHECK_IN_TYPES).optional(),
});
export type CheckInData = z.infer<typeof CheckInData>;

export const EmptyData = z.strictObject({});

export const PhotoData = z.strictObject({ photo: PhotoRefData, caption: z.string().min(1).max(2000).nullable() });
export type PhotoData = z.infer<typeof PhotoData>;

export const CrownData = z.strictObject({ week: COUNT, holders: z.array(MEMBER_ID).max(100), healthConnect: HEALTH_CONNECT });
export type CrownData = z.infer<typeof CrownData>;

const Bar = z.strictObject({ done: COUNT, target: COUNT, onCourse: z.boolean() });

export const TableRowData = z.strictObject({
  memberId: MEMBER_ID,
  rank: COUNT,
  score: COUNT,
  outOf: COUNT,
  sessions: COUNT,
  dryDays: COUNT,
  holdsCrown: z.boolean(),
  mostImproved: z.strictObject({ up: COUNT }).nullable(),
  metTarget: z.boolean(),
});

export const RoundUpData = z.strictObject({
  week: z.strictObject({ number: COUNT, monday: z.string(), startsOn: z.string(), endsOn: z.string() }),
  people: z.array(TableRowData).max(100),
  bars: z.strictObject({ sessions: Bar, dryDays: Bar }),
  healthConnect: HEALTH_CONNECT,
});
export type RoundUpData = z.infer<typeof RoundUpData>;

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const SeasonData = z.strictObject({ startsOn: DATE, endsOn: DATE });
export type SeasonData = z.infer<typeof SeasonData>;

export const BOOK_KINDS = ['workout', 'recipe'] as const;
export const PLAN_PARTS = ['morning', 'midday', 'evening'] as const;
/** A book line's title: empty once the line is taken back, so a person's words do not stay in it. */
const BOOK_TITLE_MAX = 60;

export const BookData = z.strictObject({ kind: z.enum(BOOK_KINDS), title: z.string().max(BOOK_TITLE_MAX), itemId: z.uuid() });
export type BookData = z.infer<typeof BookData>;

export const PlanData = z.strictObject({
  date: DATE,
  part: z.enum(PLAN_PARTS),
  type: z.enum(CHECK_IN_TYPES).nullable(),
});
export type PlanData = z.infer<typeof PlanData>;

export const ChallengeData = z.strictObject({ kind: z.enum(CHALLENGE_KINDS) });
export type ChallengeData = z.infer<typeof ChallengeData>;
export const ChallengeDoneData = ChallengeData.extend({ healthConnect: HEALTH_CONNECT });
export type ChallengeDoneData = z.infer<typeof ChallengeDoneData>;

export type EventData =
  | Readonly<{ type: 'check_in'; data: CheckInData }>
  | Readonly<{ type: 'pint'; data: Record<string, never> }>
  | Readonly<{ type: 'joined'; data: Record<string, never> }>
  | Readonly<{ type: 'left'; data: Record<string, never> }>
  | Readonly<{ type: 'crown'; data: CrownData }>
  | Readonly<{ type: 'round_up'; data: RoundUpData }>
  | Readonly<{ type: 'book'; data: BookData }>
  | Readonly<{ type: 'plan'; data: PlanData }>
  | Readonly<{ type: 'challenge_set'; data: ChallengeData }>
  | Readonly<{ type: 'challenge_done'; data: ChallengeDoneData }>
  | Readonly<{ type: 'season'; data: SeasonData }>
  | Readonly<{ type: 'photo'; data: PhotoData }>
  | AheadData
  | SharedData;

/** PRD-002's line types (the book, plans, the week's challenge). */
export const EVERY_DAY_TYPES = ['book', 'plan', 'challenge_set', 'challenge_done'] as const;
export type EveryDayType = (typeof EVERY_DAY_TYPES)[number];

/** Whether a line is one of PRD-002's. */
export function isEveryDayLine<T extends EventData>(line: T): line is Extract<T, Readonly<{ type: EveryDayType }>> {
  return (EVERY_DAY_TYPES as readonly string[]).includes(line.type);
}

const SCHEMAS: Readonly<Record<EventType, z.ZodType>> = {
  check_in: CheckInData,
  pint: EmptyData,
  joined: EmptyData,
  left: EmptyData,
  crown: CrownData,
  round_up: RoundUpData,
  book: BookData,
  plan: PlanData,
  challenge_set: ChallengeData,
  challenge_done: ChallengeDoneData,
  season: SeasonData,
  photo: PhotoData,
  ...AHEAD_SCHEMAS,
  ...SHARED_SCHEMAS,
};

const isEventType = (type: string): type is EventType => (EVENT_TYPES as readonly string[]).includes(type);

/** A line's type and data, checked; null when the row holds something this server cannot read. */
export function eventDataOf(type: string, data: unknown): EventData | null {
  if (!isEventType(type)) return null;
  const parsed = SCHEMAS[type].safeParse(data);
  // The schema is the type's own, so the pair is one of EventData's.
  return parsed.success ? ({ type, data: parsed.data } as EventData) : null;
}

/** A week's table as a round_up line keeps it: by memberId, no names, and marked when Health Connect
 * gave any of what it was worked out from. */
export function roundUpDataOf(table: WeekTable, healthConnect: boolean): RoundUpData {
  return {
    week: table.week,
    people: table.people.map(({ displayName: _name, ...row }) => row),
    bars: table.bars,
    ...(healthConnect ? { healthConnect: true as const } : {}),
  };
}
