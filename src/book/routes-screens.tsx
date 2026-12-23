// The book's screens as the route files mount them (rule 4.4: a route only mounts its screen):
// Workouts, Recipes, Ask Trainer, Ask Chef, "What can I cook from this?" and one item by the
// route's id.

import { Screen } from '../ui';
import { AskScreen } from './AskScreen';
import { BookPlace } from './BookPlace';
import { CookScreen } from './CookScreen';
import { ItemScreen } from './ItemScreen';

export function WorkoutsScreen() {
  return <BookPlace kind="workout" />;
}

export function RecipesScreen() {
  return <BookPlace kind="recipe" />;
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
  // a path that names no item: the page that says it is not there, with no list to stand beside
  if (id === null) {
    return (
      <Screen scroll>
        <ItemScreen id={null} />
      </Screen>
    );
  }
  return <BookPlace key={id} id={id} />;
}
