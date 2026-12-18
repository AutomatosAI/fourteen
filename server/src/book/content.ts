// A workout or a recipe (docs/api.md, "Workouts and recipes"): one schema for a coach's draft and for
// what a person keeps in their book, so the book holds only what a draft could be. Every text is put
// on one line and follows the forfeit's one-line rule at its own length (text/names.ts). Nothing in
// one may name calories or a body measure, and a workout names no weight to lift (R9): such a draft
// is asked for again, and such a book item is refused.
//
// The book takes a body strictly (a field the contract does not name is 400); a draft from a model is
// read with the same rules, its extra fields dropped, so a coach adding a field is not a failure.
// The whole content is at most CONTENT_MAX_BYTES as the database keeps it (jsonb's text), the
// limit the table checks, so a long one is a 400 and never the database's refusal.
//
// The R9 words are looked for in each text with compatibility forms folded (NFKC: full-width letters)
// and characters that draw nothing (zero-width spaces and joiners, soft hyphens, fillers) read both
// ways, taken out and as a space, so "cal\u200Bories", "lift\u200B50kg" or "ｋｃａｌ" are found too.
// The text kept is the text sent.
//
// Chef's dinners (dinners/content.ts) and Trainer's programmes (programmes/content.ts) are built of
// these same recipes and workouts, with the same rules, so each one opens and saves as any does.
//
// An ingredient may carry the food catalogue's number for its food and its weight in grams (PRD-005
// US-505): `food`, null or left out for none. Only numbers: the server works a dish's figure out from
// them (catalogue/figure.ts), never a model. It is kept only when there is one, so a recipe with none
// is the same JSON (and hashes the same) as before `food` was there, and a phone on an older update
// keeps working. A person's body is strict about it as about any field; in a model's draft a `food`
// that does not fit is dropped, never a reason to ask again: the recipe then shows no figure.

import { createHash } from 'node:crypto';

import { z } from 'zod';

import { isOneLine, oneLineOf } from '../text/names.js';

export const PARTS = ['warm_up', 'main', 'cool_down'] as const;

/** Words that never appear in a workout or a recipe (R9): calories and body measures. */
const BODY_WORDS =
  /\b(calories?|kcals?|kilocalories?|kilojoules?|kj|bmi|body ?fat|body mass|waist size|weigh-?ins?|lose weight|weight loss|fat loss|burn fat)\b/iu;
/** A weight to lift, in a workout. */
const LIFT_WEIGHT = /\d\s*(kg|kgs|kilos?|kilograms?|lbs?|pounds?)\b/iu;

export const line = (max: number) =>
  z
    .string()
    .transform(oneLineOf)
    .refine((value) => isOneLine(value, max), { message: `must be 1 to ${max} characters on one line` });

/** An optional line: null, absent or blank is null. */
export const maybeLine = (max: number) =>
  z
    .string()
    .nullable()
    .optional()
    .transform((value) => (value === null || value === undefined ? '' : oneLineOf(value)))
    .refine((value) => value === '' || isOneLine(value, max), { message: `must be null or 1 to ${max} characters on one line` })
    .transform((value) => (value === '' ? null : value));

export const int = (min: number, max: number) => z.number().int().min(min).max(max);
export const maybeInt = (min: number, max: number) =>
  int(min, max)
    .nullable()
    .optional()
    .transform((value) => value ?? null);

/** An object schema, strict (a person's body) or dropping extra fields (a model's draft). The two
 * differ only in that; their output is the same. */
export const objectOf =
  (strict: boolean) =>
  <T extends z.core.$ZodLooseShape>(shape: T): z.ZodObject<T> =>
    strict ? z.strictObject(shape) : z.object(shape);

export type Make = ReturnType<typeof objectOf>;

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

/** A food's number in the catalogue: a Postgres integer. */
export const FOOD_ID_MAX = 2_147_483_647;
/** The most grams of one food in a recipe. */
export const FOOD_GRAMS_MAX = 5000;

export type Food = Readonly<{ id: number; grams: number }>;
export type Ingredient = Readonly<{ item: string; amount: string | null; food?: Food }>;

/** The catalogue's food and its grams; strict refuses one that does not fit, a draft drops it. */
function foodOf(strict: boolean) {
  const food = objectOf(strict)({ id: int(1, FOOD_ID_MAX), grams: int(1, FOOD_GRAMS_MAX) }).nullable().optional();
  return strict ? food : food.catch(null);
}

/** An ingredient, with `food` only when there is one. */
function ingredientOf(strict: boolean) {
  return objectOf(strict)({ item: line(60), amount: maybeLine(30), food: foodOf(strict) }).transform(
    ({ item, amount, food }): Ingredient => (food === null || food === undefined ? { item, amount } : { item, amount, food }),
  );
}

function recipeOf(strict: boolean) {
  const object = objectOf(strict);
  return object({
    kind: z.literal('recipe'),
    title: line(60),
    minutes: int(5, 240),
    serves: int(1, 12),
    ingredients: z.array(ingredientOf(strict)).min(1).max(25),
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

/** The most a content may be, in bytes of the text the database keeps (book_items_content_size). */
export const CONTENT_MAX_BYTES = 16_384;
const TOO_LONG = 'is too long to keep';
/** The issue of a content over `max` bytes. */
export const tooLongFor = (max: number): string => `${TOO_LONG}: at most ${max} bytes`;

/** Characters that draw nothing. */
const UNSEEN = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;

/** A text as the R9 test reads it: compatibility forms folded, unseen characters out, and as spaces. */
const readingsOf = (text: string): string[] => ['', ' '].map((seen) => text.normalize('NFKC').replace(UNSEEN, seen).normalize('NFKC'));

/** Why these texts break R9, or null; `lifting` also refuses a weight to lift. */
export function r9RefusalOf(texts: readonly string[], lifting: boolean): string | null {
  const readings = texts.flatMap(readingsOf);
  if (readings.some((text) => BODY_WORDS.test(text))) return 'must not mention calories, weight loss or any body measure';
  if (lifting && readings.some((text) => LIFT_WEIGHT.test(text))) return 'must not give a weight to lift';
  return null;
}

/** Why the content breaks R9, or null. */
export const r9Refusal = (content: Content): string | null => r9RefusalOf(textsOf(content), content.kind === 'workout');

/** Whether words from outside (an exercise's steps, moves/words.ts) break R9 as a workout would:
 * calories, a body measure or a weight to lift. */
export const breaksWordRules = (texts: readonly string[]): boolean =>
  texts.flatMap(readingsOf).some((text) => BODY_WORDS.test(text) || LIFT_WEIGHT.test(text));

/** The value as Postgres prints a jsonb (`{"a": 1, "b": [1, 2]}`): keys in any order give the same
 * length, which is all the size check needs. */
function jsonbTextOf(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(jsonbTextOf).join(', ')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.entries(value).map(([key, one]) => `${JSON.stringify(key)}: ${jsonbTextOf(one)}`).join(', ')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** The content's size in bytes, as the database's check counts it. */
export const contentBytesOf = (content: object): number => Buffer.byteLength(jsonbTextOf(content), 'utf8');

/** Whether a failed parse failed on the size alone among its problems. */
export const isTooLong = (error: z.ZodError): boolean => error.issues.some((issue) => issue.message.startsWith(TOO_LONG));

/** The same value with every object's keys in order, as JSON: one text for one content. */
function canonicalOf(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalOf).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalOf((value as Record<string, unknown>)[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** A hash of the content as the schema leaves it (each text on one line, nulls filled in, extra
 * fields gone): a draft and the same content kept in the book hash alike. */
export const contentHashOf = (content: object): string => createHash('sha256').update(canonicalOf(content)).digest('hex');

function contentOf(strict: boolean) {
  return z.discriminatedUnion('kind', [workoutOf(objectOf(strict)), recipeOf(strict)]);
}

const strictContent = contentOf(true);
const looseContent = contentOf(false);

export type Content = z.output<typeof looseContent>;
export type Workout = Extract<Content, { kind: 'workout' }>;
export type Recipe = Extract<Content, { kind: 'recipe' }>;

const withRules = <S extends z.ZodType<Content>>(schema: S) =>
  schema.superRefine((content, context) => {
    const refusal = r9Refusal(content);
    if (refusal !== null) context.addIssue({ code: 'custom', message: refusal, path: [] });
    if (contentBytesOf(content) > CONTENT_MAX_BYTES) context.addIssue({ code: 'custom', message: tooLongFor(CONTENT_MAX_BYTES), path: [] });
  });

/** A book item's content as a person sends it: strict. */
export const bookContent = withRules(strictContent);

/** A coach's draft: the same rules, its extra fields dropped. */
export const draftContent = withRules(looseContent);

/** One workout or one recipe inside a longer content (a programme's session, a night's dinner), with
 * every rule of its own, its size included: what fits here fits the book. */
export const workoutIn = (strict: boolean) => withRules(workoutOf(objectOf(strict)));
export const recipeIn = (strict: boolean) => withRules(recipeOf(strict));
