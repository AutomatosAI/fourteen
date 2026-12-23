// A group's dinners (PRD-009 US-904; docs/api.md, "A group's dinners"): what each of its routes takes,
// and what they answer. The app's side of the same shapes is src/group-dinners/schemas.ts there; both
// are held to one file of examples, server/contract/group-dinners.json. The dinners themselves are
// the person's own week as kept (content.ts). Pure.

import { z } from 'zod';

import { line, maybeLine, r9RefusalOf } from '../book/content.js';
import { memberRef } from '../together/schemas.js';
import { AISLES, dinnersContent, SHOPPING_MAX } from './content.js';
import { mondaySchema } from './week.js';

/** The most things people added that a week's list holds at once. */
export const ADDED_MAX = 40;
/** How long after the week's Sunday a group's dinners are kept, in days. */
export const GROUP_DINNERS_KEPT_DAYS = 14;

/** Sharing: no dinners are in the body, the server reads the person's own. */
export const shareBody = z.strictObject({ replace: z.boolean() });

const stamp = z.iso.datetime({ offset: true });
/** A tick, or its taking off, and when the phone made it. */
export const tickBody = z.strictObject({ ticked: z.boolean(), at: stamp });

/** A thing added to the list, by the word rules of the dinners' own list. */
export const addBody = z
  .strictObject({ aisle: z.enum(AISLES), item: line(60), amount: maybeLine(30) })
  .superRefine((added, context) => {
    const refusal = r9RefusalOf([added.item, added.amount ?? ''], false);
    if (refusal !== null) context.addIssue({ code: 'custom', message: refusal });
  });
export type Added = z.output<typeof addBody>;

const text = (max: number) => z.string().min(1).max(max);

export const listItem = z.strictObject({
  id: z.uuid(),
  aisle: z.enum(AISLES),
  item: text(60),
  amount: text(30).nullable(),
  ticked: z.strictObject({ member: memberRef.nullable(), at: z.iso.datetime() }).nullable(),
  // when it was last ticked or unticked, so a phone can stamp its own tick after it; null while never
  changedAt: z.iso.datetime().nullable(),
  addedBy: memberRef.nullable(),
});
export type ListItem = z.output<typeof listItem>;

/** GET and PUT /v1/groups/current/dinners/{week}. */
export const groupDinnersAnswer = z.strictObject({
  id: z.uuid(),
  week: mondaySchema,
  by: memberRef,
  writer: z.enum(['chef']).nullable(),
  content: dinnersContent,
  list: z.array(listItem).max(SHOPPING_MAX + ADDED_MAX),
});
export type GroupDinnersView = z.output<typeof groupDinnersAnswer>;

/** POST …/list and PUT …/list/{itemId}. */
export const listItemAnswer = z.strictObject({ item: listItem });

/** Today's `dinnerTonight`. */
export const dinnerTonight = z.strictObject({ title: text(60), by: memberRef });
export type DinnerTonight = z.output<typeof dinnerTonight>;
