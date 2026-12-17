// User-facing copy for big nights (PRD-004 US-403). Plain UK English, short, and nothing in it
// scolds. The words on the day are the PRD's own, fixed: no model writes any of them. A night kept
// to yourself is said to stay on the phone, because it does.

import type { AddedLinesCopy } from '../consent/strings';
import type { BigNightKind } from './kinds';

/** The kinds as they are picked. */
export const KIND_WORDS: Readonly<Record<BigNightKind, string>> = Object.freeze({
  night_out: 'Night out',
  work_do: 'Work do',
  wedding: 'Wedding',
  stag_or_hen: 'Stag or hen',
  match: 'Match day',
  birthday: 'Birthday',
  other: 'Something else',
});

/** The kinds as a line runs on: "Sam has a night out on Saturday." */
export const KIND_IN_LINE: Readonly<Record<BigNightKind, string>> = Object.freeze({
  night_out: 'a night out',
  work_do: 'a work do',
  wedding: 'a wedding',
  stag_or_hen: 'a stag or hen',
  match: 'a match',
  birthday: 'a birthday',
  other: 'a big night',
});

/** The group's line for a night told to it (event line `big_night`). */
export const NIGHT_LINE_COPY = Object.freeze({
  tonight: 'tonight',
  tomorrow: 'tomorrow',
  on: (day: string) => `on ${day}`,
  ahead: (name: string, what: string, when: string) => `${name} has ${what} ${when}. Back them.`,
  gone: (name: string, what: string, day: string) => `${name} had ${what} on ${day}.`,
});

/** Round the added lines, before the first night told (src/consent/MoreFirst.tsx). */
export const NIGHT_WORDING_COPY: AddedLinesCopy = Object.freeze({
  title: 'Before you tell the group',
  intro: 'This sends something new, so we added these lines to what you agreed to:',
  agree: 'Agree and tell them',
  notNow: 'Not now',
});
