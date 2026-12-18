// Which wger exercise shows which move (PRD-004 US-414): wger-moves.json, a list read by eye. A row
// is a move's name as Fourteen says it, one wger exercise id, and the uuid of the one picture of it
// that was looked at: that picture and no other is kept, so one uploaded to wger later, however it
// is marked, never takes its place (server/README.md, "Who a picture is from"). A wrong picture is worse than none,
// so a name goes in only once its picture was looked at, in a pull request, and nothing here ever
// guesses from a name that is near.
//
// A name is looked up as the phone keeps a move's kilos (src/lifted/lifted.ts, `moveKey`): trimmed,
// one space, lower case. Two names may show one exercise ("Squats", "Bodyweight squats"): the first
// of them in the list is the one Trainer is asked to use. The file is checked when the server
// starts: a row that cannot be read, or a name given twice, stops it.

import { z } from 'zod';

import { isOneLine } from '../text/names.js';
import rows from './wger-moves.json' with { type: 'json' };

/** The longest move's name, as the book's schema has it (book/content.ts). */
export const MOVE_NAME_MAX = 60;

const Row = z.strictObject({
  name: z.string().refine((value) => value === value.trim() && isOneLine(value, MOVE_NAME_MAX)),
  wger: z.number().int().positive().max(2_147_483_647),
  picture: z.uuid(),
});
export type ListedMove = z.output<typeof Row>;

/** What a move's name is looked up by. */
export const moveKeyOf = (name: string): string => name.trim().replace(/\s+/gu, ' ').toLowerCase();

const keysDiffer = (list: readonly ListedMove[]): boolean => new Set(list.map((row) => moveKeyOf(row.name))).size === list.length;

/** Two names of one exercise name the same picture. */
const picturesAgree = (list: readonly ListedMove[]): boolean =>
  list.every((row) => list.every((other) => other.wger !== row.wger || other.picture === row.picture));

const List = z
  .array(Row)
  .refine(keysDiffer, { message: 'a move is named twice' })
  .refine(picturesAgree, { message: 'one exercise is given two pictures' });

/** A list as the file holds it, checked. */
export const listOf = (value: unknown): readonly ListedMove[] => Object.freeze(List.parse(value));

/** The list in the repository. */
export const LISTED_MOVES = listOf(rows);

/** The wger exercises the list names, each once, in its order. */
export const exercisesOf = (list: readonly ListedMove[]): readonly number[] => [...new Set(list.map((row) => row.wger))];

/** The picture of an exercise that was looked at, by its uuid at wger. */
export const reviewedPictureOf = (list: readonly ListedMove[], exercise: number): string | null =>
  list.find((row) => row.wger === exercise)?.picture ?? null;

/** The names a coach is asked to use: the first the list gives each exercise. */
export const preferredNames = (list: readonly ListedMove[] = LISTED_MOVES): readonly string[] =>
  list.filter((row, at) => list.findIndex((other) => other.wger === row.wger) === at).map((row) => row.name);

/** The fixed words that ask Trainer to use the list's names, so a draft's moves have a picture more
 * often: for a workout's draft and a programme's. Empty while the list is. They are this
 * repository's own names, never anything a person or wger wrote. */
export function preferNamesWords(list: readonly ListedMove[] = LISTED_MOVES): string {
  const names = preferredNames(list);
  return names.length === 0 ? '' : `Prefer these names for moves, whenever one is the move you mean: ${names.join(', ')}.`;
}
