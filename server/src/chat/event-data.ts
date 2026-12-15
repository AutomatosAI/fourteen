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

import { z } from 'zod';

import { CHECK_IN_SOURCES, CHECK_IN_TYPES } from '../scoring/index.js';
import type { WeekTable } from '../scoring/week-table.js';

export const EVENT_TYPES = ['check_in', 'pint', 'joined', 'left', 'crown', 'round_up', 'photo'] as const;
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
});
export type CheckInData = z.infer<typeof CheckInData>;

export const EmptyData = z.strictObject({});

export const PhotoData = z.strictObject({ photo: PhotoRefData, caption: z.string().min(1).max(2000).nullable() });
export type PhotoData = z.infer<typeof PhotoData>;

export const CrownData = z.strictObject({ week: COUNT, holders: z.array(MEMBER_ID).max(100) });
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
});
export type RoundUpData = z.infer<typeof RoundUpData>;

export type EventData =
  | Readonly<{ type: 'check_in'; data: CheckInData }>
  | Readonly<{ type: 'pint'; data: Record<string, never> }>
  | Readonly<{ type: 'joined'; data: Record<string, never> }>
  | Readonly<{ type: 'left'; data: Record<string, never> }>
  | Readonly<{ type: 'crown'; data: CrownData }>
  | Readonly<{ type: 'round_up'; data: RoundUpData }>
  | Readonly<{ type: 'photo'; data: PhotoData }>;

const SCHEMAS: Readonly<Record<EventType, z.ZodType>> = {
  check_in: CheckInData,
  pint: EmptyData,
  joined: EmptyData,
  left: EmptyData,
  crown: CrownData,
  round_up: RoundUpData,
  photo: PhotoData,
};

const isEventType = (type: string): type is EventType => (EVENT_TYPES as readonly string[]).includes(type);

/** A line's type and data, checked; null when the row holds something this server cannot read. */
export function eventDataOf(type: string, data: unknown): EventData | null {
  if (!isEventType(type)) return null;
  const parsed = SCHEMAS[type].safeParse(data);
  // The schema is the type's own, so the pair is one of EventData's.
  return parsed.success ? ({ type, data: parsed.data } as EventData) : null;
}

/** A week's table as a round_up line keeps it: by memberId, no names. */
export function roundUpDataOf(table: WeekTable): RoundUpData {
  return {
    week: table.week,
    people: table.people.map(({ displayName: _name, ...row }) => row),
    bars: table.bars,
  };
}
