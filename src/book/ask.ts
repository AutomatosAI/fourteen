// What the person asks Trainer or Chef for (PRD-002 US-204, US-205; docs/api.md POST
// /v1/workouts/drafts, POST /v1/recipes/drafts): the choices, and the few words they may add ("sore
// left knee", what is in the fridge, what to avoid), or a coach's reply laid out again ("Make it a
// workout"). Every free text is screened before it is sent (checkBeforeSend, as a private turn
// is): a hit sends nothing and the screen shows the safety card, keeping what was typed. An empty
// line is sent as null. Pure.

import { checkBeforeSend, type SendTopic } from '../safety/gate';
import { charactersOf, isOneLine, tidy } from '../lib/typed-names';
import type { PhotoPicks, RecipeAsk, WorkoutAsk } from './api';

export const WORKOUT_MINUTES = [15, 20, 30, 45, 60] as const;
export const KITS = ['none', 'band', 'dumbbells', 'gym'] as const;
export const FOCUSES = ['full_body', 'legs', 'upper_body', 'core', 'cardio', 'mobility'] as const;
export const RECIPE_MINUTES = [15, 30, 45, 60] as const;
export const SERVES_FEWEST = 1;
export const SERVES_MOST = 12;
/** The most a line the person adds may hold (`have`, `avoid`, a workout's note). */
export const LINE_MOST = 300;
/** The most a reply's words sent to be laid out may hold. */
export const TEXT_MOST = 4_000;

export type WorkoutChoices = Readonly<{
  minutes: (typeof WORKOUT_MINUTES)[number];
  kit: (typeof KITS)[number];
  focus: (typeof FOCUSES)[number];
  note: string;
}>;

export type RecipeChoices = Readonly<{
  minutes: (typeof RECIPE_MINUTES)[number];
  serves: number;
  have: string;
  avoid: string;
}>;

/** The choices beside a photo (US-415): what is in the fridge is in the picture. */
export type PhotoChoices = Omit<RecipeChoices, 'have'>;

export const FIRST_WORKOUT: WorkoutChoices = Object.freeze({
  minutes: 30,
  kit: 'none',
  focus: 'full_body',
  note: '',
});

export const FIRST_RECIPE: RecipeChoices = Object.freeze({
  minutes: 30,
  serves: 2,
  have: '',
  avoid: '',
});

export const FIRST_PHOTO: PhotoChoices = Object.freeze({ minutes: 30, serves: 2, avoid: '' });

/** Why an ask is not sent: the safety gate's topic, or a line the server would refuse. */
export type AskProblem =
  | Readonly<{ kind: 'safety'; topic: SendTopic }>
  | Readonly<{ kind: 'long' }>
  | Readonly<{ kind: 'characters' }>;

export type Prepared<T> =
  Readonly<{ ok: true; ask: T }> | Readonly<{ ok: false; problem: AskProblem }>;

/** A line as sent: tidied, null when empty; or why it cannot go. Every line asked of a coach. */
export function askLineOf(typed: string, most: number): string | null | AskProblem {
  const line = tidy(typed);
  if (line === '') return null;
  if (charactersOf(line) > most) return { kind: 'long' };
  if (!isOneLine(line)) return { kind: 'characters' };
  const check = checkBeforeSend(line);
  return check.ok ? line : { kind: 'safety', topic: check.topic };
}

export const isAskProblem = (value: string | null | AskProblem): value is AskProblem =>
  value !== null && typeof value === 'object';

export function prepareWorkoutAsk(choices: WorkoutChoices): Prepared<WorkoutAsk> {
  const note = askLineOf(choices.note, LINE_MOST);
  if (isAskProblem(note)) return { ok: false, problem: note };
  const { minutes, kit, focus } = choices;
  return { ok: true, ask: { minutes, kit, focus, note } };
}

const servesOf = (serves: number) =>
  Math.min(SERVES_MOST, Math.max(SERVES_FEWEST, Math.round(serves)));

export function prepareRecipeAsk(choices: RecipeChoices): Prepared<RecipeAsk> {
  const have = askLineOf(choices.have, LINE_MOST);
  if (isAskProblem(have)) return { ok: false, problem: have };
  const avoid = askLineOf(choices.avoid, LINE_MOST);
  if (isAskProblem(avoid)) return { ok: false, problem: avoid };
  return {
    ok: true,
    ask: { minutes: choices.minutes, serves: servesOf(choices.serves), have, avoid },
  };
}

/** What goes with a photo (US-415): its one typed line screened as any other. */
export function preparePhotoAsk(choices: PhotoChoices): Prepared<PhotoPicks> {
  const avoid = askLineOf(choices.avoid, LINE_MOST);
  if (isAskProblem(avoid)) return { ok: false, problem: avoid };
  return { ok: true, ask: { minutes: choices.minutes, serves: servesOf(choices.serves), avoid } };
}

/** A coach's reply sent to be laid out as a workout or a recipe: `{ text }`, screened too. */
export function prepareFromReply(text: string): Prepared<Readonly<{ text: string }>> {
  const words = text.trim().slice(0, TEXT_MOST);
  if (words === '') return { ok: false, problem: { kind: 'long' } };
  const check = checkBeforeSend(words);
  return check.ok
    ? { ok: true, ask: { text: words } }
    : { ok: false, problem: { kind: 'safety', topic: check.topic } };
}

/** The kind of check-in a drafted workout is, from what was asked (the finish offers it first). */
export function checkInTypeOfFocus(focus: WorkoutChoices['focus'] | null) {
  if (focus === 'cardio') return 'hiit' as const;
  if (focus === 'mobility') return 'yoga' as const;
  return 'strength' as const;
}
