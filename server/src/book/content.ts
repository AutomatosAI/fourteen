// A workout or a recipe (docs/api.md, "Workouts and recipes"): one schema for a coach's draft and for
// what a person keeps in their book, so the book holds only what a draft could be. Every text is put
// on one line and follows the forfeit's one-line rule at its own length (text/names.ts). Nothing in
// one may name calories or a body measure, and a workout names no weight to lift (R9): such a draft
// is asked for again, and such a book item is refused.
//
// The book takes a body strictly (a field the contract does not name is 400); a draft from a model is
// read with the same rules, its extra fields dropped, so a coach adding a field is not a failure.

import { z } from 'zod';

import { isOneLine, oneLineOf } from '../text/names.js';

export const PARTS = ['warm_up', 'main', 'cool_down'] as const;

/** Words that never appear in a workout or a recipe (R9): calories and body measures. */
const BODY_WORDS =
  /\b(calories?|kcal|kilocalories?|kilojoules?|kj|bmi|body ?fat|body mass|waist size|weigh-?ins?|lose weight|weight loss|fat loss|burn fat)\b/iu;
/** A weight to lift, in a workout. */
const LIFT_WEIGHT = /\d\s*(kg|kgs|kilos?|kilograms?|lbs?|pounds?)\b/iu;

const line = (max: number) =>
  z
    .string()
    .transform(oneLineOf)
    .refine((value) => isOneLine(value, max), { message: `must be 1 to ${max} characters on one line` });

/** An optional line: null, absent or blank is null. */
const maybeLine = (max: number) =>
  z
    .string()
    .nullable()
    .optional()
    .transform((value) => (value === null || value === undefined ? '' : oneLineOf(value)))
    .refine((value) => value === '' || isOneLine(value, max), { message: `must be null or 1 to ${max} characters on one line` })
    .transform((value) => (value === '' ? null : value));

const int = (min: number, max: number) => z.number().int().min(min).max(max);
const maybeInt = (min: number, max: number) =>
  int(min, max)
    .nullable()
    .optional()
    .transform((value) => value ?? null);

/** An object schema, strict (a person's body) or dropping extra fields (a model's draft). The two
 * differ only in that; their output is the same. */
const objectOf =
  (strict: boolean) =>
  <T extends z.core.$ZodLooseShape>(shape: T): z.ZodObject<T> =>
    strict ? z.strictObject(shape) : z.object(shape);

type Make = ReturnType<typeof objectOf>;

function workoutOf(object: Make) {
  const move = object({
    name: line(60),
    reps: maybeInt(1, 100),
    seconds: maybeInt(5, 1800),
    rest: int(0, 300),
    note: maybeLine(140),
  }).refine((one) => (one.reps === null) !== (one.seconds === null), { message: 'needs exactly one of reps and seconds' });
  const part = object({ part: z.enum(PARTS), rounds: int(1, 10), moves: z.array(move).min(1).max(12) });
  return object({
    kind: z.literal('workout'),
    title: line(60),
    minutes: int(5, 120),
    kit: z.array(line(30)).max(6),
    parts: z
      .array(part)
      .min(1)
      .max(3)
      .refine((parts) => partsInOrder(parts.map((one) => one.part)), { message: 'must be warm_up, main and cool_down, each at most once, in that order, with main' }),
  });
}

function recipeOf(object: Make) {
  return object({
    kind: z.literal('recipe'),
    title: line(60),
    minutes: int(5, 240),
    serves: int(1, 12),
    ingredients: z.array(object({ item: line(60), amount: maybeLine(30) })).min(1).max(25),
    steps: z.array(line(280)).min(1).max(12),
    note: maybeLine(200),
  });
}

function partsInOrder(parts: readonly string[]): boolean {
  const order = parts.map((part) => PARTS.indexOf(part as (typeof PARTS)[number]));
  return parts.includes('main') && order.every((index, at) => at === 0 || index > (order[at - 1] ?? -1));
}

/** Every text in the content: for the R9 words, and the words a report keeps. */
export function textsOf(content: Content): string[] {
  if (content.kind === 'recipe') {
    return [content.title, content.note ?? '', ...content.steps, ...content.ingredients.flatMap((one) => [one.item, one.amount ?? ''])];
  }
  const moves = content.parts.flatMap((part) => part.moves.flatMap((move) => [move.name, move.note ?? '']));
  return [content.title, ...content.kit, ...moves];
}

/** Why the content breaks R9, or null. */
export function r9Refusal(content: Content): string | null {
  const texts = textsOf(content);
  if (texts.some((text) => BODY_WORDS.test(text))) return 'must not mention calories, weight loss or any body measure';
  if (content.kind === 'workout' && texts.some((text) => LIFT_WEIGHT.test(text))) return 'must not give a weight to lift';
  return null;
}

function contentOf(object: Make) {
  return z.discriminatedUnion('kind', [workoutOf(object), recipeOf(object)]);
}

const strictContent = contentOf(objectOf(true));
const looseContent = contentOf(objectOf(false));

export type Content = z.output<typeof looseContent>;
export type Workout = Extract<Content, { kind: 'workout' }>;
export type Recipe = Extract<Content, { kind: 'recipe' }>;

const withR9 = <S extends z.ZodType<Content>>(schema: S) =>
  schema.superRefine((content, context) => {
    const refusal = r9Refusal(content);
    if (refusal !== null) context.addIssue({ code: 'custom', message: refusal, path: [] });
  });

/** A book item's content as a person sends it: strict. */
export const bookContent = withR9(strictContent);

/** A coach's draft: the same rules, its extra fields dropped. */
export const draftContent = withR9(looseContent);
