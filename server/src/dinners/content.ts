// Chef's dinners for a week and their one shopping list (PRD-004 US-404; docs/api.md, "Chef's
// dinners"): one schema for Chef's draft and for what the person keeps. Each night's recipe is the
// book's own (book/content.ts), with its limits and its rules, so it opens, saves to the book and is
// shared from there as any recipe is.
//
// Days are named `mon` to `sun`, never dated: the week they are in is the route's. The nights are in
// week order, each at most once, so `leftoversFrom` can only name an earlier night of the plan (a
// chain is fine: Wednesday from Tuesday from Monday). Each aisle is there at most once. What is wrong
// is said with where it is, never with the words sent, so Chef can be asked again with it.

import { z } from 'zod';

import { contentBytesOf, line, maybeLine, objectOf, r9RefusalOf, recipeIn, tooLongFor } from '../book/content.js';

export const NIGHTS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Night = (typeof NIGHTS)[number];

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

/** The most items on the list, over all its aisles. */
export const SHOPPING_MAX = 60;
/** The most the dinners may be, in bytes of the text the database keeps (dinner_weeks_content_size). */
export const DINNERS_MAX_BYTES = 49_152;

type Place = Readonly<{ day: Night; leftoversFrom: Night | null }>;

const inWeekOrder = (nights: readonly Place[]): boolean =>
  nights.every((night, at) => at === 0 || NIGHTS.indexOf(night.day) > NIGHTS.indexOf(nights[at - 1]?.day ?? 'sun'));

/** The nights whose leftovers come from no earlier night of the plan: their places in it. */
const strayLeftovers = (nights: readonly Place[]): number[] =>
  nights.flatMap((night, at) =>
    night.leftoversFrom === null || nights.slice(0, at).some((earlier) => earlier.day === night.leftoversFrom) ? [] : [at],
  );

function nightsOf(strict: boolean) {
  const night = objectOf(strict)({
    day: z.enum(NIGHTS),
    recipe: recipeIn(strict),
    leftoversFrom: z
      .enum(NIGHTS)
      .nullable()
      .optional()
      .transform((value) => value ?? null),
  });
  return z
    .array(night)
    .min(1)
    .max(NIGHTS.length)
    .superRefine((nights, context) => {
      if (!inWeekOrder(nights)) context.addIssue({ code: 'custom', message: 'must be in week order, mon to sun, each day at most once' });
      for (const at of strayLeftovers(nights)) {
        context.addIssue({ code: 'custom', message: 'must be null or the day of an earlier night here', path: [at, 'leftoversFrom'] });
      }
    });
}

function shoppingOf(strict: boolean) {
  const object = objectOf(strict);
  const aisle = object({
    aisle: z.enum(AISLES, { error: `must be one of ${AISLES.join(', ')}` }),
    items: z
      .array(object({ item: line(60), amount: maybeLine(30) }))
      .min(1)
      .max(SHOPPING_MAX),
  });
  return z
    .array(aisle)
    .min(1)
    .max(AISLES.length)
    .superRefine((shopping, context) => {
      if (new Set(shopping.map((one) => one.aisle)).size !== shopping.length) {
        context.addIssue({ code: 'custom', message: 'must have each aisle at most once' });
      }
      if (shopping.reduce((sum, one) => sum + one.items.length, 0) > SHOPPING_MAX) {
        context.addIssue({ code: 'custom', message: `must hold at most ${SHOPPING_MAX} items over all the aisles` });
      }
      const refusal = r9RefusalOf(
        shopping.flatMap((one) => one.items.flatMap((item) => [item.item, item.amount ?? ''])),
        false,
      );
      if (refusal !== null) context.addIssue({ code: 'custom', message: refusal });
    });
}

const dinnersOf = (strict: boolean) =>
  objectOf(strict)({ kind: z.literal('dinners'), nights: nightsOf(strict), shopping: shoppingOf(strict) }).superRefine((content, context) => {
    if (contentBytesOf(content) > DINNERS_MAX_BYTES) context.addIssue({ code: 'custom', message: tooLongFor(DINNERS_MAX_BYTES), path: [] });
  });

/** The dinners as a person sends them to be kept: strict. */
export const dinnersContent = dinnersOf(true);
/** Chef's draft of them: the same rules, its extra fields dropped. */
export const dinnersDraft = dinnersOf(false);

export type Dinners = z.output<typeof dinnersDraft>;
