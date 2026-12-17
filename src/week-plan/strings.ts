// User-facing copy for the week plan (PRD-004 US-401, US-402). Plain UK English, short. The
// suggestion is a rule's, not a model's, so its line says where it comes from and nothing here
// carries the AI caption. Changing your mind says nothing to anyone. Nothing praises or scolds.

import type { AddedLinesCopy } from '../consent/strings';

export const WEEK_PLAN_COPY = Object.freeze({
  title: 'Your week ahead',
  thisWeek: 'This week',
  nextWeek: 'Next week',
  whichWeek: 'Which week',
  /** Today's card. */
  cardThis: 'Set out the rest of this week’s sessions.',
  cardNext: 'Set out next week’s sessions.',
  cardPlanned: (days: string) => `You’re in on ${days}.`,
  plan: 'Plan my week',
  open: 'See my week',
  /** The screen. */
  loading: 'Loading your week…',
  outOfDate: 'Showing what this phone holds. It updates when you’re back online.',
  strip: 'Your week by day',
  suggesting: 'Setting out your week…',
  suggested: 'Suggested from your target and the days you usually train.',
  nothingToSuggest: 'Nothing left to suggest this week. You can still add a day.',
  use: 'Use this plan',
  change: 'Change it',
  addDay: 'Add a day',
  suggestAgain: 'Suggest my week',
  keepMine: 'Keep what I have',
  notSuggested: 'Your week couldn’t be set out this time.',
  tryAgain: 'Try again',
  kept: 'Your week is planned.',
  takenBack: 'Taken back.',
  /** Changing it. */
  changeLead: 'Tap a day to add a session or change it.',
  addLabel: (day: string) => `Add ${day}`,
  when: 'When',
  whenLabel: (day: string) => `When on ${day}`,
  what: 'What, if you like',
  anything: 'Not saying',
  moveTo: 'Move it to',
  drop: 'Take this day out',
  save: 'Save my week',
  takeBack: 'Take my week back',
  cancel: 'Cancel',
  /** What a day says in the strip and the list. */
  trained: 'trained',
  gone: 'gone by',
  free: 'nothing planned',
  /** A change the server would not take. */
  dayClosed: 'One of those days has gone. Check your week and try again.',
  weekClosed: 'That week can’t be planned just now. Pick the other one.',
});

/** Round the added lines, before the first week kept (src/consent/MoreFirst.tsx). */
export const WEEK_WORDING_COPY: AddedLinesCopy = Object.freeze({
  title: 'Before you plan your week',
  intro: 'This keeps something new, so we added these lines to what you agreed to:',
  agree: 'Agree and carry on',
  notNow: 'Not now',
});
