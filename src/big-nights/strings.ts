// User-facing copy for big nights (PRD-004 US-403). Plain UK English, short, and nothing in it
// scolds. The words on the day are the PRD's own, fixed: no model writes any of them. A night kept
// to yourself is said to stay on the phone, because it does.

import type { AddedLinesCopy } from '../consent/strings';
import type { BigNightKind } from './kinds';
import { deviceWord } from '../layout/device';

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

/** Marking one, the week's list, and Today. */
export const BIG_NIGHT_COPY = Object.freeze({
  /** On the week screen. */
  title: 'Big nights',
  lead: 'A night that will be hard? Mark it, and your week keeps the morning after clear.',
  mark: 'Mark a big night',
  onlyYou: `Only you. It stays on this ${deviceWord()}.`,
  /** Until the server has said which nights were told: it may have been, on another phone. */
  onThisPhone: `Marked on this ${deviceWord()}.`,
  toldNamed: (group: string) => `You told ${group}.`,
  toldGroup: 'You told your group.',
  remove: 'Take it back',
  removeLabel: (kind: string, day: string) => `Take back: ${kind}, ${day}`,
  removed: 'Taken back.',
  /** The sheet. */
  sheetTitle: 'Mark a big night',
  when: 'When',
  what: 'What is it?',
  tonight: 'Tonight',
  tomorrow: 'Tomorrow',
  who: 'Who do you want to tell?',
  justMe: 'Just me',
  justMeNote: `It stays on this ${deviceWord()}. Nothing is sent.`,
  tellGroup: 'Tell the group',
  tellNamed: (group: string) => `Tell ${group}`,
  tellsWhich: (group: string) => `“Tell” goes to ${group}`,
  tellNote: (line: string) => `They’ll see: “${line}”`,
  neverMind: 'Never mind',
  markedJustMe: 'Marked. Only you know.',
  markedTold: 'Marked, and your group knows.',
  dayClosed: 'That night can’t be marked now. Pick another.',
  /** From the pint sheet. */
  fromPint: 'Mark a big night ahead',
  /** On the day (the PRD's words, fixed). */
  tonightTitle: 'Big night tonight.',
  tonightBody: 'Have a plan for what you’ll order instead.',
  askChef: 'Ask Chef for a good alcohol-free drink',
  /** The morning after: asked privately, and answered to nobody. */
  afterTitle: 'You had a big night',
  afterBody: 'How did it go?',
  tellAuto: 'Tell Auto',
  done: 'Done',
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
