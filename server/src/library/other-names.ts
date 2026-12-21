// The other names of the library's moves (PRD-007): other-names.json, a list read by eye. The library
// has wger's names ("Slow Squat", "Knee to Chest Stretch"), and a workout says a move its own way
// ("Bodyweight squats", "Lying knee hug"), so the same name alone (match.ts) opens few of a workout's
// moves. A row is a move's name as a workout says it and the library's number for that move.
//
// A row goes in, by a pull request, once the library's own page for the move was read: it is the same
// move, whatever kit is held; it has steps or a picture that show how; and no picture of it carries
// another owner's mark. Nothing here guesses, and a name with no such move has no row: no link is better
// than a wrong one. A row whose move the library no longer has does nothing. The checked list of
// pictures (moves/list.ts) comes first, so a name on both would be read there.
//
// A name is looked up as a move's name is everywhere (moves/list.ts, `moveKeyOf`). The file is checked
// when the server starts: a row that cannot be read, or a name given twice, stops it.

import { z } from 'zod';

import { MOVE_NAME_MAX, moveKeyOf } from '../moves/list.js';
import { isOneLine } from '../text/names.js';
import rows from './other-names.json' with { type: 'json' };

const Row = z.strictObject({
  name: z.string().refine((value) => value === value.trim() && isOneLine(value, MOVE_NAME_MAX)),
  wger: z.number().int().positive().max(2_147_483_647),
});
const List = z
  .array(Row)
  .refine((list) => new Set(list.map((row) => moveKeyOf(row.name))).size === list.length, { message: 'a move is named twice' });

/** A name as it is looked up, to the library's number for its move. */
export type OtherNames = ReadonlyMap<string, number>;

/** A list as the file holds it, checked. */
export const otherNamesOf = (value: unknown): OtherNames => new Map(List.parse(value).map((row) => [moveKeyOf(row.name), row.wger]));

/** The list in the repository. */
export const OTHER_NAMES = otherNamesOf(rows);
