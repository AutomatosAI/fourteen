// User-facing copy for workouts, recipes and the group's book (PRD-002 US-204, US-205). No
// designer frames exist for these screens: the words follow the app's (plain UK English, short).
// Nothing here talks of calories, weight or bodies (R9).

import type { ContentKind } from './content';
import { deviceWord } from '../layout/device';

export const BOOK_COPY = Object.freeze({
  workouts: 'Workouts',
  recipes: 'Recipes',
  workoutsLine: 'Ready-made ones to follow move by move, or ask Trainer for one.',
  recipesLine: 'Ready-made ones to cook, or ask Chef for one.',
  yours: 'Yours',
  groupBook: 'The group’s book',
  noneYours: (kind: ContentKind) =>
    kind === 'workout' ? 'Workouts you save show here.' : 'Recipes you save show here.',
  noneGroup: 'Nothing shared yet. Add one of yours from its page.',
  ask: (kind: ContentKind) =>
    kind === 'workout' ? 'Ask Trainer for a workout' : 'Ask Chef for a recipe',
  loading: 'Loading your book…',
  minutes: (count: number) => `${count} min`,
  serves: (count: number) => `Serves ${count}`,
  addedBy: (name: string) => `Added by ${name}`,
  addedByYou: 'Added by you',
  shared: 'In the group’s book',
  fromCoach: (coach: string) => `From ${coach}`,
  fromApp: 'Comes with the app',
  /** The AI caption on anything a coach wrote (FR-14). */
  writtenByAi: (coach: string) => `Written by AI · ${coach}`,
  outOfDate: `Showing what this ${deviceWord()} holds. It updates when you’re back online.`,
  /** Under a recipe's picture, and under a list that has one (PRD-009 US-901). */
  pictureByAi: 'Picture made with AI',
  picturesByAi: 'Pictures made with AI',
  /** Today's card outside a season: something to follow or cook meanwhile. */
  somethingToDo: 'Something to do',
});

export const ASK_COPY = Object.freeze({
  workoutTitle: 'Ask Trainer',
  recipeTitle: 'Ask Chef',
  workoutLead: 'Pick what suits today. Trainer writes the session for you to follow.',
  recipeLead: 'Say what you have. Chef writes something to cook.',
  howLong: 'How long',
  minutes: (count: number) => `${count} min`,
  kit: 'Kit',
  kits: Object.freeze({ none: 'No kit', band: 'A band', dumbbells: 'Dumbbells', gym: 'A gym' }),
  focus: 'Focus',
  focuses: Object.freeze({
    full_body: 'Full body',
    legs: 'Legs',
    upper_body: 'Upper body',
    core: 'Core',
    cardio: 'Cardio',
    mobility: 'Mobility',
  }),
  note: 'Anything Trainer should know?',
  noteHelper: 'Like “sore left knee”. You can leave it empty.',
  serves: 'Serves',
  fewer: 'Fewer people',
  more: 'More people',
  servesValue: (count: number) => `Serves ${count}`,
  have: 'What’s in the fridge?',
  haveHelper: 'Like “chicken, peppers, rice”. You can leave it empty.',
  avoid: 'Anything to avoid?',
  avoidHelper: 'Like “no nuts” or “no mushrooms”.',
  send: (coach: string) => `Ask ${coach}`,
  writing: (coach: string, kind: ContentKind) =>
    kind === 'workout' ? `${coach} is writing your workout…` : `${coach} is writing your recipe…`,
  couldNot: (coach: string, kind: ContentKind) =>
    kind === 'workout'
      ? `${coach} couldn’t make a workout this time. Ask again?`
      : `${coach} couldn’t make a recipe this time. Ask again?`,
  long: 'That’s a bit long. Keep it to one short line.',
  characters: 'Keep it to one line of ordinary text.',
  start: 'Start',
  save: 'Save',
  askAgain: 'Ask again',
  tryAgain: 'Try again',
  saved: (kind: ContentKind) =>
    kind === 'workout' ? 'Saved to your workouts.' : 'Saved to your recipes.',
  /** On a coach's reply in a private thread. */
  makeWorkout: 'Make it a workout',
  makeRecipe: 'Make it a recipe',
});

/** What can I cook from this? (PRD-004 US-415): Chef's recipe from the person's own photo. */
export const COOK_COPY = Object.freeze({
  title: 'What can I cook from this?',
  lead: 'Take a photo of the fridge or a cupboard. Chef writes a recipe from the food in it.',
  goesTo: 'The photo goes to Chef, never to your group. Its place and time are taken out first.',
  photo: 'Your photo of what you have',
  another: 'Use another photo',
  noFood:
    'Chef couldn’t make out any food in that photo. Try another, closer up or with more light.',
  gone: 'That photo isn’t there for Chef any more. Take it again.',
  held: 'Chef’s recipe was held back, so it isn’t shown. Ask again?',
  tooSlow: 'Chef took too long this time. Your photo is still here. Ask again?',
  /** The server has photos to Chef off now (400 invalid_request). */
  off: 'Chef can’t look at photos just now. You can ask in words instead.',
  consent: 'Photos need your OK first. Once you’ve agreed, ask again.',
});

export const ITEM_COPY = Object.freeze({
  notFound: 'That one isn’t in your book any more.',
  back: 'Back to the book',
  kitNeeded: (kit: string) => `You need: ${kit}`,
  noKit: 'No kit needed',
  parts: Object.freeze({ warm_up: 'Warm-up', main: 'Main part', cool_down: 'Cool-down' }),
  rounds: (count: number) => (count === 1 ? 'Once through' : `${count} rounds`),
  reps: (count: number) => `${count} ${count === 1 ? 'rep' : 'reps'}`,
  seconds: (count: number) => secondsWords(count),
  rest: (count: number) => `then rest ${secondsWords(count)}`,
  allergy: 'Check labels if anyone has an allergy.',
  needs: 'What you need',
  needsHint: 'Tick each one as you go.',
  method: 'Method',
  step: (count: number) => `Step ${count}`,
  tick: (item: string, ticked: boolean) => (ticked ? `${item}, ticked` : item),
  start: 'Start the workout',
  save: 'Save to my book',
  saveCopy: 'Save a copy',
  copied: 'A copy is in your book.',
  share: 'Add to the group’s book',
  shared: 'Added to the group’s book.',
  unshare: 'Take out of the group’s book',
  unshared: 'Taken out of the group’s book.',
  remove: 'Delete',
  removeTitle: (title: string) => `Delete “${title}”?`,
  removeBody:
    'It goes from your book, and from the group’s if it’s there. Copies others saved stay.',
  removeConfirm: 'Delete',
  removeCancel: 'Keep it',
  removed: 'Deleted.',
  report: 'Report this',
  full: 'Your book is full: 100 is the most. Delete one to make room.',
  noGroup: 'You’re not in a group just now.',
  failed: 'That didn’t work. Try again.',
});

function secondsWords(count: number): string {
  if (count < 60) return `${count} s`;
  const minutes = Math.floor(count / 60);
  const seconds = count % 60;
  return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds} s`;
}

/** The chat's line for a book event (`book`): the title in quotes, or none when it is held back. */
export const BOOK_LINE_COPY = Object.freeze({
  added: (name: string, title: string) => `${name} added “${title}” to the group’s book.`,
  addedKind: (name: string, kind: ContentKind) => `${name} added a ${kind} to the group’s book.`,
});
