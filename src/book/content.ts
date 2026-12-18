// A workout and a recipe as the contract shapes them (PRD-002 US-204, US-205; docs/api.md, The
// book): one schema for what a coach drafts, what the book holds and what comes with the app. A
// workout's parts are each `warm_up`, `main` or `cool_down`, at most once, in that order, with
// `main` always there; each move has exactly one of `reps` and `seconds`. Every text is a line
// other people are shown (src/lib/typed-names.ts isShownLine: the forfeit's one-line rule, no
// piled combining marks, something visible), its length counted in characters as the server
// counts them. A field the contract does not name is dropped, never a
// reason to refuse. An ingredient may carry the food catalogue's number for its food and its grams
// (PRD-005 US-505): `food`, null or left out for none; one that does not fit is dropped, never a
// reason to refuse the recipe (it only means no figure). Pure.

import { z } from 'zod';

import { charactersOf, isShownLine } from '../lib/typed-names';

/** The most characters in a workout's or a recipe's title (docs/api.md, The book). */
export const TITLE_MOST = 60;

/** One line of `fewest` to `most` characters, shown to other people. */
export const line = (fewest: number, most: number) =>
  z.string().refine((text) => {
    const count = charactersOf(text);
    return count >= fewest && count <= most && isShownLine(text);
  }, `one line of ${fewest} to ${most} characters`);

const whole = (fewest: number, most: number) => z.number().int().min(fewest).max(most);

export const PART_ORDER = ['warm_up', 'main', 'cool_down'] as const;
export const PartNameSchema = z.enum(PART_ORDER);
export type PartName = z.infer<typeof PartNameSchema>;

export const MoveSchema = z
  .object({
    name: line(1, 60),
    reps: whole(1, 100).nullable(),
    seconds: whole(5, 1800).nullable(),
    rest: whole(0, 300),
    note: line(1, 140).nullable(),
  })
  .refine((move) => (move.reps === null) !== (move.seconds === null), 'reps or seconds, not both');
export type Move = z.infer<typeof MoveSchema>;

export const PartSchema = z.object({
  part: PartNameSchema,
  rounds: whole(1, 10),
  moves: z.array(MoveSchema).min(1).max(12),
});
export type Part = z.infer<typeof PartSchema>;

/** Each part at most once, in the contract's order, and the main part always there. */
export function partsInOrder(parts: readonly Pick<Part, 'part'>[]): boolean {
  const order = parts.map((each) => PART_ORDER.indexOf(each.part));
  const rising = order.every((at, index) => index === 0 || at > (order[index - 1] ?? -1));
  return rising && parts.some((each) => each.part === 'main');
}

export const WorkoutSchema = z.object({
  kind: z.literal('workout'),
  title: line(1, TITLE_MOST),
  minutes: whole(5, 120),
  kit: z.array(line(1, 30)).max(6),
  parts: z.array(PartSchema).min(1).max(3).refine(partsInOrder, 'parts in order, main there'),
});
export type Workout = z.infer<typeof WorkoutSchema>;

/** The most grams of one food, and the largest number the catalogue gives (docs/api.md, The book). */
export const FOOD_GRAMS_MOST = 5000;
export const FOOD_ID_MOST = 2_147_483_647;

export const FoodSchema = z.object({
  id: whole(1, FOOD_ID_MOST),
  grams: whole(1, FOOD_GRAMS_MOST),
});
export type Food = z.infer<typeof FoodSchema>;

export const IngredientSchema = z.object({
  item: line(1, 60),
  amount: line(1, 30).nullable(),
  food: FoodSchema.nullable().optional().catch(undefined),
});
export type Ingredient = z.infer<typeof IngredientSchema>;

export const RecipeSchema = z.object({
  kind: z.literal('recipe'),
  title: line(1, TITLE_MOST),
  minutes: whole(5, 240),
  serves: whole(1, 12),
  ingredients: z.array(IngredientSchema).min(1).max(25),
  steps: z.array(line(1, 280)).min(1).max(12),
  note: line(1, 200).nullable(),
});
export type Recipe = z.infer<typeof RecipeSchema>;

export const ContentSchema = z.discriminatedUnion('kind', [WorkoutSchema, RecipeSchema]);
export type Content = z.infer<typeof ContentSchema>;
export type ContentKind = Content['kind'];

/** Every text a piece of content holds, in reading order: what the safety gate reads. */
export function textsOf(content: Content): readonly string[] {
  if (content.kind === 'recipe') {
    return [
      content.title,
      ...content.ingredients.flatMap((each) => [each.item, each.amount ?? '']),
      ...content.steps,
      content.note ?? '',
    ].filter((text) => text !== '');
  }
  return [
    content.title,
    ...content.kit,
    ...content.parts.flatMap((part) => part.moves.flatMap((move) => [move.name, move.note ?? ''])),
  ].filter((text) => text !== '');
}
