// A week's dinners and their one shopping list as the contract shapes them (PRD-004 US-404;
// docs/api.md, Chef's dinners): one schema for Chef's draft, what the server keeps and the draft
// the phone holds until the person decides. Each night's recipe is the book's own
// (src/book/content.ts), so it opens, saves and is shared as any recipe is. Nights are named by
// their day, in week order, each at most once; leftovers come from an earlier night here; each
// aisle is there at most once. A field the contract does not name is dropped. Pure.

import { z } from 'zod';

import { line, RecipeSchema, textsOf } from '../book/content';
import { contentPasses, screenedLine } from '../book/screen-content';

export const NIGHTS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export const NightSchema = z.enum(NIGHTS);
export type Night = z.infer<typeof NightSchema>;

/** In the order a shop is walked: the list is drawn and shared in this order. */
export const AISLES = [
  'veg_and_fruit',
  'meat_and_fish',
  'dairy_and_eggs',
  'bakery',
  'tins_and_jars',
  'dry_goods',
  'frozen',
  'herbs_and_spices',
  'other',
] as const;
export type Aisle = (typeof AISLES)[number];

/** The most items on the list, over all its aisles. */
export const SHOPPING_MOST = 60;

const DinnerSchema = z.object({
  day: NightSchema,
  recipe: RecipeSchema,
  leftoversFrom: NightSchema.nullable(),
});
export type Dinner = z.infer<typeof DinnerSchema>;

const ShoppingItemSchema = z.object({ item: line(1, 60), amount: line(1, 30).nullable() });
export type ShoppingItem = z.infer<typeof ShoppingItemSchema>;

const AisleSchema = z.object({
  aisle: z.enum(AISLES),
  items: z.array(ShoppingItemSchema).min(1).max(SHOPPING_MOST),
});
export type AisleItems = z.infer<typeof AisleSchema>;

const at = (night: Night) => NIGHTS.indexOf(night);

/** In week order, each day at most once. */
export function nightsInOrder(dinners: readonly Pick<Dinner, 'day'>[]): boolean {
  return dinners.every(
    (dinner, index) => index === 0 || at(dinner.day) > at(dinners[index - 1]?.day ?? 'sun'),
  );
}

/** Leftovers come from a night here that is before the one that uses them. */
export function leftoversFromEarlier(
  dinners: readonly Pick<Dinner, 'day' | 'leftoversFrom'>[],
): boolean {
  return dinners.every(
    ({ leftoversFrom }, index) =>
      leftoversFrom === null || dinners.slice(0, index).some((each) => each.day === leftoversFrom),
  );
}

function listFits(shopping: readonly AisleItems[]): boolean {
  const items = shopping.reduce((sum, each) => sum + each.items.length, 0);
  return (
    items <= SHOPPING_MOST && new Set(shopping.map((each) => each.aisle)).size === shopping.length
  );
}

export const DinnersSchema = z.object({
  kind: z.literal('dinners'),
  nights: z
    .array(DinnerSchema)
    .min(1)
    .max(NIGHTS.length)
    .refine(nightsInOrder, 'in week order, each day at most once')
    .refine(leftoversFromEarlier, 'leftovers from an earlier night here'),
  shopping: z
    .array(AisleSchema)
    .min(1)
    .max(AISLES.length)
    .refine(listFits, `each aisle at most once, ${SHOPPING_MOST} items in all`),
});
export type Dinners = z.infer<typeof DinnersSchema>;

/** An item as it is drawn, ticked and shared: "2 red onions", "olive oil". */
export function itemWords({ item, amount }: ShoppingItem): string {
  return amount === null ? item : `${amount} ${item}`;
}

/** Every text the dinners hold, the shopping list as it is drawn: what the safety gate reads. */
export function dinnersTexts(dinners: Dinners): readonly string[] {
  return [
    ...dinners.nights.flatMap((night) => textsOf(night.recipe)),
    ...dinners.shopping.flatMap((each) => each.items.map(itemWords)),
  ];
}

/**
 * The dinners when every word of them may be shown; null when any is held back (docs/safety.md):
 * whole or not at all, so no half of a plan is ever drawn.
 */
export function screenedDinners(dinners: Dinners): Dinners | null {
  const recipes = dinners.nights.every((night) => contentPasses(night.recipe));
  const list = dinners.shopping.every((each) =>
    each.items.every((item) => screenedLine(itemWords(item)) !== null),
  );
  return recipes && list ? dinners : null;
}

/** The dinner of a night, or null when the plan has none. */
export function dinnerOn(dinners: Dinners, night: Night): Dinner | null {
  return dinners.nights.find((each) => each.day === night) ?? null;
}
