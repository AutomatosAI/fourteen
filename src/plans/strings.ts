// User-facing copy for who's training (PRD-002 US-207). Changing your mind says nothing to anyone.

import type { CheckInType, PlanPart } from '../today/schemas';

export const PLAN_COPY = Object.freeze({
  today: 'Training today?',
  tomorrow: 'Training tomorrow?',
  imIn: 'I’m in',
  when: 'When',
  whenLabel: 'When you’ll train',
  what: 'What, if you like',
  anything: 'Not saying',
  save: 'Save',
  cancel: 'Cancel',
  change: 'Change',
  out: 'I’m not now',
  youreIn: (when: string) => `You’re in: ${when}.`,
  nobody: 'Nobody has said yet.',
  meToo: 'Me too',
  meTooLabel: (name: string) => `Me too, with ${name}`,
  saved: 'You’re in.',
  removed: 'Taken back. Nobody is told.',
  dayClosed: 'That day has gone. Try tomorrow.',
  failed: 'That didn’t save. Try again.',
  whoIsIn: 'Who’s in',
});

export const PART_WORDS: Readonly<Record<PlanPart, string>> = Object.freeze({
  morning: 'Morning',
  midday: 'Midday',
  evening: 'Evening',
});

/** A session as a line runs on: "a run", "a gym session". */
export const TYPE_IN_LINE: Readonly<Record<CheckInType, string>> = Object.freeze({
  strength: 'a gym session',
  run: 'a run',
  walk: 'a walk',
  cycle: 'a cycle',
  swim: 'a swim',
  hiit: 'a HIIT session',
  yoga: 'yoga',
  sport: 'sport',
  other: 'a session',
});

/** When, as a line says it: "this morning", "tomorrow at midday", "Saturday evening". */
export const WHEN_WORDS = Object.freeze({
  today: Object.freeze({
    morning: 'this morning',
    midday: 'at midday today',
    evening: 'this evening',
  }),
  tomorrow: Object.freeze({
    morning: 'tomorrow morning',
    midday: 'tomorrow at midday',
    evening: 'tomorrow evening',
  }),
  other: (weekday: string, part: PlanPart) =>
    part === 'midday' ? `${weekday} at midday` : `${weekday} ${part}`,
});

/** The chat's line for a plan (event line `plan`). */
export const PLAN_LINE_COPY = Object.freeze({
  line: (name: string, when: string) => `${name} is training ${when}.`,
  lineWith: (name: string, what: string, when: string) => `${name} is in for ${what} ${when}.`,
});
