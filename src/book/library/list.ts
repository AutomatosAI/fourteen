// What the library shows on Workouts and Recipes, worked out from the server's list (PRD-007): the
// filters there are to pick, and the rows in cards, a recipe's by its meal and a workout's by its kit,
// each card's rows in the server's order. Pure.

import { FIGURES_COPY } from '../../recipe-figures/strings';
import { FOCUSES, KITS } from '../ask';
import { recipeStand, workoutStand, type Stand } from '../pictures/stand';
import { ASK_COPY, BOOK_COPY } from '../strings';
import {
  COURSES,
  type Course,
  type Focus,
  type Kit,
  type RecipeRow,
  type WorkoutRow,
} from './schemas';
import { BOOK_LIBRARY_COPY } from './strings';

/** A row as it is drawn: its title, one line under it and, from a server with pictures, its square. */
export type ShownRow = Readonly<{
  id: string;
  title: string;
  summary: string;
  stand: Stand | null;
}>;
/** A card of rows under its label. */
export type Shelf = Readonly<{ label: string; rows: readonly ShownRow[] }>;

/** The keys at least one row has, in their order. */
const keysOf = <K extends string, R>(
  rows: readonly R[],
  order: readonly K[],
  keyOf: (row: R) => K,
): readonly K[] => order.filter((key) => rows.some((row) => keyOf(row) === key));

/** What each filter offers: only what the list has. */
export const coursesIn = (rows: readonly RecipeRow[]) => keysOf(rows, COURSES, (row) => row.course);
export const kitsIn = (rows: readonly WorkoutRow[]) => keysOf(rows, KITS, (row) => row.kit);
export const focusesIn = (rows: readonly WorkoutRow[]) => keysOf(rows, FOCUSES, (row) => row.focus);

/** What is picked, while its filter still offers it: a refreshed list may have no row of it left. */
export const stillOffered = <K extends string>(
  picked: K | null,
  options: readonly K[],
): K | null => (picked !== null && options.includes(picked) ? picked : null);

const lineOf = (parts: readonly (string | null)[]): string =>
  parts.filter((part): part is string => part !== null).join(' · ');

/** The app's own says so on its row: the caption over the list is the coach's (FR-14). */
const markOf = (row: Pick<RecipeRow, 'by'>): string | null =>
  row.by === 'app' ? BOOK_COPY.fromApp : null;

/** "15 min · Serves 2 · 540 kcal · 24 g protein": the figure when it has one and figures are shown. */
export function recipeLine(row: RecipeRow, figures: boolean): string {
  const figure = figures ? row.figure : null;
  return lineOf([
    BOOK_COPY.minutes(row.minutes),
    BOOK_COPY.serves(row.serves),
    figure === null ? null : FIGURES_COPY.short(figure.kcal, figure.protein),
    markOf(row),
  ]);
}

/** "20 min · Legs": its kit is its card's label. */
export function workoutLine(row: WorkoutRow): string {
  return lineOf([BOOK_COPY.minutes(row.minutes), ASK_COPY.focuses[row.focus], markOf(row)]);
}

type Shelving<K, R> = Readonly<{
  key: (row: R) => K;
  label: (key: K) => string;
  line: (row: R) => string;
  stand: (row: R) => Stand | null;
}>;

/** The rows in a card for each key, in the keys' order; a key with no row has no card. */
function shelvesOf<K extends string, R extends Readonly<{ id: string; title: string }>>(
  rows: readonly R[],
  order: readonly K[],
  { key: keyOf, label, line, stand }: Shelving<K, R>,
): readonly Shelf[] {
  return keysOf(rows, order, keyOf).map((key) => ({
    label: label(key),
    rows: rows
      .filter((row) => keyOf(row) === key)
      .map((row) => ({ id: row.id, title: row.title, summary: line(row), stand: stand(row) })),
  }));
}

/** The recipes in a card for each meal, or only the meal picked. */
export function recipeShelves(
  rows: readonly RecipeRow[],
  course: Course | null,
  figures: boolean,
): readonly Shelf[] {
  return shelvesOf(
    rows.filter((row) => course === null || row.course === course),
    COURSES,
    {
      key: (row) => row.course,
      label: (key) => BOOK_LIBRARY_COPY.courses[key],
      line: (row) => recipeLine(row, figures),
      stand: (row) => recipeStand(row.picture),
    },
  );
}

/** What the workouts are narrowed by; null for any. */
export type WorkoutPicks = Readonly<{ focus: Focus | null; kit: Kit | null }>;

/** The workouts the picks leave, in a card for each kit. */
export function workoutShelves(
  rows: readonly WorkoutRow[],
  { focus, kit }: WorkoutPicks,
): readonly Shelf[] {
  return shelvesOf(
    rows.filter(
      (row) => (focus === null || row.focus === focus) && (kit === null || row.kit === kit),
    ),
    KITS,
    {
      key: (row) => row.kit,
      label: (key) => ASK_COPY.kits[key],
      line: workoutLine,
      stand: (row) => workoutStand(row.picture, row.kit),
    },
  );
}
