// Every push's words, in one place (docs/api.md, "What is pushed"). A body is filled only with
// display names, the title of a library workout and facts the group already sees: never a message's text, a
// workout's title a person may have typed (no phone has checked it on a lock screen), a score, a count of
// dry days or any private number. The title is always the group's name.

import { COACH_NAMES as NAMES, type Coach } from '../chat/coaches.js';
import { CHECK_IN_WORDS } from '../chat/words.js';
import type { CheckInType } from '../scoring/index.js';

export const PUSH_KINDS = [
  'mention',
  'message',
  'check_in',
  'pint',
  'round_up',
  'trained_today',
  'challenge_set',
  'cheer',
  'plan',
  'big_night',
  'league_crown',
  'training_now',
  'together',
] as const;
export type PushKind = (typeof PUSH_KINDS)[number];

/** A coach as a push names them (chat/coaches.ts): "Auto", "Trainer", "Chef", "Physio", "Sleep". */
export const COACH_NAMES: Readonly<Record<Coach, string>> = NAMES;

export const PUSH_WORDS = {
  mention: (name: string): string => `${name} mentioned you.`,
  message: (name: string): string => `${name} posted in the group.`,
  checkIn: (name: string, type: CheckInType, minutes: number): string =>
    `${name} checked in: ${CHECK_IN_WORDS[type]}, ${minutes} min.`,
  pint: (name: string): string => `${name} is thinking about a pint. Talk them out of it.`,
  roundUp: "Auto has posted this week's round-up.",
  trainedToday: (trained: number, total: number, rest: number): string =>
    rest === 1
      ? `${trained} of ${total} have trained today. You're the one who hasn't.`
      : `${trained} of ${total} have trained today. You're one of the ${rest}.`,
  challengeSet: "This week's challenge is up.",
  cheer: (name: string): string => `${name} cheered you on.`,
  plan: (name: string): string => `${name} is training tomorrow. Are you in?`,
  bigNight: (name: string): string => `${name}'s big night is tonight. Back them.`,
  leagueCrown: (group: string): string => `${group} took the league crown this week.`,
  trainingNow: (name: string): string => `${name} is training now. Join in?`,
  together: (name: string, workout: string | null): string => `${name} is about to start ${workout ?? 'a workout'}. Join in?`,
} as const;
