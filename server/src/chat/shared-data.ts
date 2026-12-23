// What PRD-009's event lines hold (chat_events.data), as ahead-data.ts holds PRD-004's:
//
//   together        { title, people: [memberId] }   a room's end: who finished the workout, in the
//                   order they finished, two at least; no member of its own. `wordsBy`, never sent to
//                   anyone, is whose workout it was when it was not the library's: the title is theirs
//   dinners_shared  { week }   a member shared the dinners of that Monday's week with the group
//
// A `together` line never says who stopped, nor who opened the room, nor a minute.

import { z } from 'zod';

export const SHARED_TYPES = ['together', 'dinners_shared'] as const;
export type SharedType = (typeof SHARED_TYPES)[number];

/** A `together` line names two at least; with fewer left to name there is no line. */
export const TOGETHER_FEWEST = 2;
const GROUP_MOST = 20;
const TITLE_MAX = 60;

export const TogetherData = z.strictObject({
  title: z.string().min(1).max(TITLE_MAX),
  people: z.array(z.string().min(1).max(64)).max(GROUP_MOST),
  wordsBy: z.string().min(1).max(64).optional(),
});
export type TogetherData = z.infer<typeof TogetherData>;
export const DinnersSharedData = z.strictObject({ week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

export type SharedData =
  | Readonly<{ type: 'together'; data: TogetherData }>
  | Readonly<{ type: 'dinners_shared'; data: z.infer<typeof DinnersSharedData> }>;

export const SHARED_SCHEMAS: Readonly<Record<SharedType, z.ZodType>> = {
  together: TogetherData,
  dinners_shared: DinnersSharedData,
};

/** Whether a line is one of PRD-009's. */
export function isSharedLine<T extends Readonly<{ type: string }>>(line: T): line is Extract<T, Readonly<{ type: SharedType }>> {
  return (SHARED_TYPES as readonly string[]).includes(line.type);
}

/** A `together` line's data naming only those `keep` keeps; null when fewer than two are left. */
export function peopleKept(data: TogetherData, keep: (memberId: string) => boolean): TogetherData | null {
  const people = data.people.filter(keep);
  if (people.length < TOGETHER_FEWEST) return null;
  return people.length === data.people.length ? data : { ...data, people };
}
