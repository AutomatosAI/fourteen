// A group's dinners (docs/api.md, "A group's dinners"): what the app sends and what the server
// answers, read with zod. The server's side of the same shapes is server/src/dinners/shared-schemas.ts;
// both are held to one file of examples, server/contract/group-dinners.json. The dinners are Chef's
// words, or a member's: held back by the safety gate, none of them is kept (as src/dinners/schemas.ts).
// A thing someone added that is held back is left out of the list, and the rest stays.

import { z } from 'zod';

import { TITLE_MOST, line } from '../book/content';
import { screenedLine } from '../book/screen-content';
import {
  AISLES,
  DinnersSchema,
  itemWords,
  screenedDinners,
  SHOPPING_MOST,
  type Aisle,
} from '../dinners/content';
import { MemberRefSchema } from '../group/member-ref';

/** The most things people added that a week's list holds at once. */
export const ADDED_MOST = 40;

const Id = z.string().min(1).max(200);
const Stamp = z.string().datetime({ offset: true });
const Monday = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** What each call sends. */
export type ShareBody = Readonly<{ replace: boolean }>;
export type TickBody = Readonly<{ ticked: boolean; at: string }>;
export type AddBody = Readonly<{ aisle: Aisle; item: string; amount: string | null }>;

const RawListItemSchema = z.object({
  id: Id,
  aisle: z.enum(AISLES),
  item: line(1, 60),
  amount: line(1, 30).nullable(),
  /** Who ticked it and when; `member` is null for someone no longer here to name. */
  ticked: z.object({ member: MemberRefSchema.nullable(), at: Stamp }).nullable(),
  /** When it was last ticked or unticked; null while never, and from a server before it said. */
  changedAt: Stamp.nullable().catch(null),
  /** Who added it; null for one of the dinners' own. */
  addedBy: MemberRefSchema.nullable(),
});
export type ListItem = z.infer<typeof RawListItemSchema>;

/** One thing on the list, or null for one this version cannot read or whose words are held back. */
export function listItemOf(value: unknown): ListItem | null {
  const read = RawListItemSchema.safeParse(value);
  return read.success && screenedLine(itemWords(read.data)) !== null ? read.data : null;
}

const RawSchema = z.object({
  /** What a report names. */
  id: Id,
  week: Monday,
  by: MemberRefSchema,
  /** Chef's, for the caption; null for a person's own. */
  writer: z.enum(['chef']).nullable().catch(null),
  content: DinnersSchema,
  list: z
    .array(z.unknown())
    .max(SHOPPING_MOST + ADDED_MOST)
    .transform((values) =>
      values.map(listItemOf).filter((item): item is ListItem => item !== null),
    ),
});
type Whole = z.infer<typeof RawSchema>;

/**
 * A group's dinners for a week: none, held back by the gate (no word of them kept; the id is, for a
 * report), or whole.
 */
export type GroupDinners =
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'held'; id: string }>
  | (Readonly<{ kind: 'shared' }> & Readonly<Whole>);

export const NO_GROUP_DINNERS: GroupDinners = Object.freeze({ kind: 'none' });

/** `200` of the read and of the share. */
export const GroupDinnersSchema = RawSchema.transform((whole): GroupDinners => {
  const content = screenedDinners(whole.content);
  return content === null ? { kind: 'held', id: whole.id } : { kind: 'shared', ...whole, content };
});

/** `{ item }` of a tick and of an addition; one that cannot be read is an invalid answer. */
export const ListItemAnswerSchema = z.object({ item: z.unknown() }).transform((answer, context) => {
  const item = listItemOf(answer.item);
  if (item === null) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'a thing on the list' });
    return z.NEVER;
  }
  return item;
});

/** Today's `dinnerTonight`: null when its title is held back, so Today says nothing of it. */
export const DinnerTonightSchema = z
  .object({ title: line(1, TITLE_MOST), by: MemberRefSchema })
  .transform((dinner) => (screenedLine(dinner.title) === null ? null : dinner));
export type DinnerTonight = NonNullable<z.infer<typeof DinnerTonightSchema>>;
