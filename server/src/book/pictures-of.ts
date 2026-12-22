// Which picture a recipe or a workout has (docs/api.md, "A recipe's picture" and "A workout's
// picture"), found once for everything one answer holds, so no row has a query of its own.
//
// A recipe's is the library's, when its content is the same as a library recipe's (the content the
// schema leaves, keys in any order: what `by` is compared by). Any edit and it has none.
//
// A workout's is the first move of the main part that has one, by what POST /v1/moves/lookup answers
// for that name (moves/routes.ts): the checked list's picture, from the copy kept here. Nothing here
// asks another site.

import type { AppDeps } from '../deps.js';
import { moveKeyOf } from '../moves/list.js';
import { moveView } from '../moves/routes.js';
import type { KeptMove } from '../moves/store.js';
import { contentHashOf, type Content, type Recipe, type Workout } from './content.js';
import type { LibraryItem } from './library-store.js';
import { NEVER_ON_A_ROW, type RecipePicture, type WorkoutPicture } from './picture-schemas.js';

export type PictureDeps = Pick<AppDeps, 'chat' | 'moves' | 'recipePictures'>;

export type PictureFinder = Readonly<{
  recipe: (content: Recipe) => RecipePicture | null;
  workout: (content: Workout) => WorkoutPicture | null;
}>;

export const pictureIn = (find: PictureFinder, content: Content): RecipePicture | WorkoutPicture | null =>
  content.kind === 'recipe' ? find.recipe(content) : find.workout(content);

const NO_RECIPE = (): null => null;

async function recipeFinder(deps: PictureDeps, contents: readonly Content[], library?: readonly LibraryItem[]): Promise<PictureFinder['recipe']> {
  if (deps.recipePictures.count === 0 || !contents.some((content) => content.kind === 'recipe')) return NO_RECIPE;
  const items = library ?? (await deps.chat.bookLibrary.all());
  const byContent = new Map(
    items.flatMap((item) => {
      const picture = item.kind === 'recipe' ? deps.recipePictures.of(item.id) : null;
      return picture === null ? [] : [[contentHashOf(item.content), picture] as const];
    }),
  );
  return (content) => byContent.get(contentHashOf(content)) ?? null;
}

const mainNames = (workout: Workout): readonly string[] =>
  workout.parts.filter((part) => part.part === 'main').flatMap((part) => part.moves.map((move) => move.name));

/** The move's picture under its name in the workout, or nothing. */
function shownAs(move: string, kept: KeptMove | undefined): readonly WorkoutPicture[] {
  const picture = kept === undefined ? null : (moveView(move, kept)?.picture ?? null);
  return picture === null ? [] : [{ ...picture, move }];
}

async function workoutFinder(moves: PictureDeps['moves'], contents: readonly Content[]): Promise<PictureFinder['workout']> {
  const usable = moves.list.filter((row) => !NEVER_ON_A_ROW.includes(row.wger));
  const byKey = new Map(usable.map((row) => [moveKeyOf(row.name), row.wger]));
  const exerciseOf = (name: string): number | undefined => byKey.get(moveKeyOf(name));
  const names = contents.flatMap((content) => (content.kind === 'workout' ? mainNames(content) : []));
  const exercises = [...new Set(names.flatMap((name) => exerciseOf(name) ?? []))];
  const kept = await moves.store.kept(exercises);
  return (workout) => {
    const found = mainNames(workout).flatMap((name) => {
      const exercise = exerciseOf(name);
      return shownAs(name, exercise === undefined ? undefined : kept.get(exercise));
    });
    return found[0] ?? null;
  };
}

/** What finds a picture for any of `contents`; `library` is its items, when the caller has read them. */
export async function pictureFinder(deps: PictureDeps, contents: readonly Content[], library?: readonly LibraryItem[]): Promise<PictureFinder> {
  const [recipe, workout] = await Promise.all([recipeFinder(deps, contents, library), workoutFinder(deps.moves, contents)]);
  return Object.freeze({ recipe, workout });
}
