// User-facing copy for Chef's dinners and their shopping list (PRD-004 US-404). Plain UK English,
// short. Nothing here talks of calories, portions or bodies (R9).

import type { Aisle } from './content';
import { deviceWord } from '../layout/device';
import { onlyOnAPad } from '../layout/here';

const nights = (count: number) => `${count} ${count === 1 ? 'night' : 'nights'}`;

export const DINNERS_COPY = Object.freeze({
  title: 'Dinners',
  lead: 'Chef plans the week’s dinners and writes one shopping list for them.',
  whichWeek: 'Which week',
  thisWeek: 'This week',
  nextWeek: 'Next week',
  onlyYou: 'These are yours. A group sees them, or a recipe, only when you share them.',
  loading: 'Loading your dinners…',
  outOfDate: `Showing what this ${deviceWord()} holds. It updates when you’re back online.`,
  /** On Recipes, and on the week's card. */
  entry: 'Plan my dinners',
  entryLine: 'A week of dinners and one shopping list.',
  entryWriting: 'Chef is writing your dinners…',
  entryReady: 'Chef’s dinners are ready to read.',
  entryKept: (count: number) => `${nights(count)} planned`,
  /** The kept dinners: each night, then what can be done with them. */
  dinners: 'The dinners',
  tonight: 'Tonight',
  nightLine: (minutes: number, serves: number) => `${minutes} min · Serves ${serves}`,
  leftovers: (night: string) => `Uses ${night}’s leftovers`,
  /** The week's card: "Tue: Chicken and chickpea tray bake". */
  cardLine: (night: string, title: string) => `${night}: ${title}`,
  open: 'Open the dinners',
  planAgain: 'Plan them again',
  remove: 'Delete these dinners',
  removeTitle: 'Delete these dinners?',
  removeBody: 'The shopping list goes with them. Recipes you saved to your book stay.',
  removeConfirm: 'Delete',
  removeCancel: 'Keep them',
  removed: 'Deleted.',
  heldBack: 'These dinners were held back. Plan them again.',
  /** One night's recipe. */
  notFound: 'That dinner isn’t in your plan any more.',
  back: 'Back to the dinners',
  save: 'Save to my book',
  saveHint: 'In your book you can share it with your group.',
  openInBook: 'Open it in my book',
});

export const PLAN_COPY = Object.freeze({
  nights: 'How many nights',
  nightsLeft: (count: number) =>
    `${nights(count)} left this week, so Chef plans ${count === 1 ? 'that one' : 'those'}.`,
  serves: 'Serves',
  minutes: 'Up to how long each night',
  have: 'What’s in already?',
  haveHelper: 'Like “rice, eggs, half a chicken”. It stays off the list. You can leave it empty.',
  avoid: 'Anything to avoid?',
  avoidHelper: 'Like “no nuts” or “no mushrooms”.',
  leftovers: 'Use leftovers',
  leftoversDetail: 'One night’s cooking can feed the next.',
  send: 'Ask Chef',
  replaces: 'You have dinners for this week. They stay until you keep new ones.',
  backToKept: 'Back to my dinners',
  backToDraft: 'Back to Chef’s dinners',
  writing: (week: string) => `Chef is writing the dinners for ${week}…`,
  writingLine: 'It can take a few minutes. You can leave this screen: they’ll be here.',
  weekWords: Object.freeze({ current: 'this week', next: 'next week' }),
  couldNot: 'Chef couldn’t write your dinners this time. Ask again?',
  held: 'Chef’s dinners were held back. Ask again?',
  tooSlow: 'Chef took too long this time. Try again in a minute.',
  weekGone: 'That week can’t be planned just now. Pick the other one.',
  tryAgain: 'Try again',
});

export const DRAFT_COPY = Object.freeze({
  title: 'Chef’s dinners',
  read: 'Read them first. Nothing is kept until you say.',
  replaces: 'Keeping them takes the place of the dinners you have for this week.',
  keep: 'Keep these dinners',
  kept: 'Kept. Your shopping list is ready.',
  askAgain: 'Ask again',
  putAway: 'Don’t keep them',
  putAwayDone: 'Put away.',
  report: 'Report this',
});

export const SHOPPING_COPY = Object.freeze({
  title: 'Shopping list',
  count: (ticked: number, all: number) => `${ticked} of ${all} ticked`,
  hint: `Ticks stay on this ${deviceWord()}${onlyOnAPad()}.`,
  share: 'Share the list',
  shareFailed: 'The share sheet didn’t open. Try again.',
  clear: 'Untick everything',
  aisles: Object.freeze({
    veg_and_fruit: 'Veg and fruit',
    meat_and_fish: 'Meat and fish',
    dairy_and_eggs: 'Dairy and eggs',
    bakery: 'Bakery',
    tins_and_jars: 'Tins and jars',
    dry_goods: 'Dry goods',
    frozen: 'Frozen',
    herbs_and_spices: 'Herbs and spices',
    other: 'Everything else',
  } satisfies Record<Aisle, string>),
});
