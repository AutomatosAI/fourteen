// The book's screens as the route files mount them (rule 4.4: a route only mounts its screen):
// Workouts, Recipes, Ask Trainer, Ask Chef, "What can I cook from this?" and one item by the
// route's id.

import { AskScreen } from './AskScreen';
import { BookScreen } from './BookScreen';
import { CookScreen } from './CookScreen';
import { ItemScreen } from './ItemScreen';

export function WorkoutsScreen() {
  return <BookScreen kind="workout" />;
}

export function RecipesScreen() {
  return <BookScreen kind="recipe" />;
}

export function AskTrainerScreen() {
  return <AskScreen kind="workout" />;
}

export function AskChefScreen() {
  return <AskScreen kind="recipe" />;
}

export function CookFromPhotoScreen() {
  return <CookScreen />;
}

export function ItemRoute({ id }: { readonly id: string | null }) {
  return <ItemScreen id={id} />;
}
