// User-facing copy for the recipes and workouts library (PRD-007): what Chef and Trainer wrote once
// for everyone, and the ones that come with the app. Plain UK English. Who wrote each is the book's
// caption (../strings.ts, writtenByAi, fromApp), a recipe's figure is src/recipe-figures/strings.ts's,
// and the kit and focus are the ask's words (ASK_COPY). Nothing here talks of weight or bodies (R9).

import type { ContentKind } from '../content';

export const BOOK_LIBRARY_COPY = Object.freeze({
  title: (kind: ContentKind) => (kind === 'workout' ? 'Workout library' : 'Recipe library'),
  loading: 'Loading the library…',
  couldNotRead: 'The library didn’t load just now.',
  tryAgain: 'Try again',
  any: 'Any',
  course: 'Meal',
  courses: Object.freeze({
    breakfast: 'Breakfast',
    lunch: 'Lunch',
    dinner: 'Dinner',
    snack: 'Snacks',
    drink: 'Drinks',
  }),
  /** With the filters picked, nothing is left. */
  none: (coach: string) => `None like that yet. Try fewer filters, or ask ${coach} for one.`,
  /** One item's page, while it is read, and when the library no longer has it. */
  itemLoading: 'Loading the page…',
  gone: 'That one isn’t in the library any more.',
  back: 'Go back',
});
