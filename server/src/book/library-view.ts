// The recipes and workouts library as the app reads it (PRD-007; docs/api.md, "The recipes and
// workouts library"). A list row says what an item is and no more: its steps, moves and ingredients
// come with the item, read when it is opened. A recipe's row has its figure, worked out from the
// foods' values the server keeps, however old (catalogue/library-foods.ts keeps them fresh), by the
// one sum a recipe's page has (catalogue/figure.ts). Pure.

import type { FoodValues } from '../catalogue/client.js';
import { figureOf, type Figure } from '../catalogue/figure.js';
import type { CheckInType } from '../scoring/person.js';
import type { Content, Food, Recipe } from './content.js';
import type { Course, Focus, Kit, LibraryItem, LibraryRecipe, LibraryWorkout } from './library-store.js';
import type { RecipePicture, WorkoutPicture } from './picture-schemas.js';
import { pictureIn, type PictureFinder } from './pictures-of.js';
import type { Writer } from './store.js';

type Row = Readonly<{ id: string; title: string; by: Writer; minutes: number }>;
export type RecipeRow = Row & Readonly<{ serves: number; course: Course; figure: Figure | null; picture: RecipePicture | null }>;
export type WorkoutRow = Row & Readonly<{ kit: Kit; focus: Focus; checkIn: CheckInType; picture: WorkoutPicture | null }>;
export type LibraryView = Readonly<{ recipes: readonly RecipeRow[]; workouts: readonly WorkoutRow[] }>;
/** One item whole; `checkIn` is the kind of check-in a workout makes, null for a recipe. `picture` is
 * its row's. */
export type LibraryItemView = Readonly<{
  id: string;
  by: Writer;
  content: Content;
  checkIn: CheckInType | null;
  picture: RecipePicture | WorkoutPicture | null;
}>;

/** The recipe's foods, or null when it has none or an ingredient with an amount has none: then it has
 * no figure, as on its page. */
export function foodsOf(recipe: Recipe): readonly Food[] | null {
  if (recipe.ingredients.some((one) => one.amount !== null && one.food === undefined)) return null;
  const foods = recipe.ingredients.flatMap((one) => one.food ?? []);
  return foods.length === 0 ? null : foods;
}

const isRecipe = (item: LibraryItem): item is LibraryRecipe => item.kind === 'recipe';
const isWorkout = (item: LibraryItem): item is LibraryWorkout => item.kind === 'workout';

/** Every food the library's recipes name, by its number, each once. */
export const foodIdsOf = (items: readonly LibraryItem[]): readonly number[] => [
  ...new Set(items.filter(isRecipe).flatMap((item) => (foodsOf(item.content) ?? []).map((food) => food.id))),
];

const rowOf = ({ id, by, content }: LibraryItem): Row => ({ id, title: content.title, by, minutes: content.minutes });

function recipeRow(item: LibraryRecipe, values: ReadonlyMap<number, FoodValues>, pictures: PictureFinder): RecipeRow {
  const foods = foodsOf(item.content);
  const figure = foods === null ? null : figureOf(item.content.serves, foods, values);
  return { ...rowOf(item), serves: item.content.serves, course: item.course, figure, picture: pictures.recipe(item.content) };
}

const workoutRow = (item: LibraryWorkout, pictures: PictureFinder): WorkoutRow => ({
  ...rowOf(item),
  kit: item.kit,
  focus: item.focus,
  checkIn: item.checkIn,
  picture: pictures.workout(item.content),
});

export const libraryViewOf = (items: readonly LibraryItem[], values: ReadonlyMap<number, FoodValues>, pictures: PictureFinder): LibraryView => ({
  recipes: items.filter(isRecipe).map((item) => recipeRow(item, values, pictures)),
  workouts: items.filter(isWorkout).map((item) => workoutRow(item, pictures)),
});

export const libraryItemViewOf = (item: LibraryItem, pictures: PictureFinder): LibraryItemView => ({
  id: item.id,
  by: item.by,
  content: item.content,
  checkIn: item.kind === 'workout' ? item.checkIn : null,
  picture: pictureIn(pictures, item.content),
});
