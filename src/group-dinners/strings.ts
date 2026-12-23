// A group's dinners' words (PRD-009 US-904). Plain UK English, short. Nothing here talks of
// calories, portions or bodies (R9).

import type { AddedLinesCopy } from '../consent/strings';
import { deviceWord } from '../layout/device';

/** The chat's line when someone shares their week's dinners with the group. */
export const GROUP_DINNERS_LINE_COPY = Object.freeze({
  shared: (name: string) => `${name} shared the week’s dinners.`,
  hint: 'Opens the group’s dinners',
});

/** Round the added lines, before the first share, tick or added thing. */
export const GROUP_DINNERS_WORDING_COPY: AddedLinesCopy = Object.freeze({
  title: 'Before you share a list',
  intro: 'Your group sees something new, so we added these lines to what you agreed to:',
  agree: 'Agree and carry on',
  notNow: 'Not now',
});

/** On the person's kept week. */
export const SHARE_COPY = Object.freeze({
  share: 'Share with a group',
  again: (group: string) => `Share again with ${group}`,
  sharedWith: (group: string) =>
    `${group} has these dinners as you shared them. A change here isn’t theirs until you share again.`,
  done: (group: string) => `Shared with ${group}.`,
  open: (group: string) => `Open the dinners in ${group}`,
  replaceTitle: 'Take their place?',
  replaceBody: (by: string | null, group: string) =>
    `${by ?? 'Someone'} has already shared this week’s dinners with ${group}. Yours would take their place. What people added to the list stays.`,
  replaceOwnBody: (group: string) =>
    `You have already shared this week’s dinners with ${group}. These would take their place.`,
  replaceConfirm: 'Share mine instead',
  replaceCancel: 'Leave them',
  notYours: (by: string | null, group: string) =>
    `${by ?? 'Someone'} has already shared this week’s dinners with ${group}. Only they or the group’s owner can change them.`,
  apart: (group: string) => `${group} has dinners for this week already.`,
  noneKept: 'Keep this week’s dinners first, then share them.',
  weekGone: 'That week can’t be shared now.',
});

/** The group's week. */
export const GROUP_WEEK_COPY = Object.freeze({
  title: 'Group dinners',
  whichWeek: 'Which week',
  loading: 'Loading the group’s dinners…',
  outOfDate: `Showing the dinners this ${deviceWord()} holds. They update when you’re back online.`,
  dinners: 'The dinners',
  none: 'No dinners shared for this week',
  noneLine: 'Plan yours, then share them with the group.',
  plan: 'Plan my dinners',
  held: 'These dinners were held back.',
  sharedBy: (name: string) => `Shared by ${name}`,
  sharedByYou: 'Shared by you',
  takeBack: 'Take these dinners back',
  takeBackTitle: 'Take these dinners back?',
  takeBackBody: 'The group’s shopping list goes with them. Your own week stays.',
  takeBackConfirm: 'Take them back',
  takeBackCancel: 'Leave them',
  takenBack: 'Taken back.',
  report: 'Report this',
  notFound: 'That dinner isn’t in the group’s week any more.',
  back: 'Back to the group’s dinners',
});

/** The one list. */
export const GROUP_LIST_COPY = Object.freeze({
  hint: (group: string) => `Everyone in ${group} sees what’s ticked.`,
  you: 'you',
  ticked: (words: string) => `${words}, ticked`,
  tickedBy: (words: string, name: string) => `${words}, ticked by ${name}`,
  waiting: (label: string) => `${label}, waiting to send`,
  /** Under a thing whose tick the others cannot see yet. */
  waitingWord: 'Waiting to send',
  waitingNote: `Ticks are kept on this ${deviceWord()} and sent when you’re back online.`,
  add: 'Add a thing',
  item: 'What to get',
  amount: 'How much',
  amountHelper: 'You can leave it empty.',
  aisle: 'Where in the shop',
  addConfirm: 'Add to the list',
  added: 'Added.',
  cancel: 'Cancel',
  takeOff: (words: string) => `Take off ${words}`,
  takenOff: 'Taken off.',
  full: 'The list is full. Take something off first.',
  held: 'Those words can’t go on the list.',
  invalid: 'The list can’t take that. Try simpler words, with no calories or weights of people.',
  gone: 'These dinners aren’t shared any more.',
});

export const GROUP_DINNERS_CARD_COPY = Object.freeze({
  current: 'This week’s dinners',
  next: 'Next week’s dinners',
  line: (by: string, ticked: number, all: number) => `Shared by ${by} · ${ticked} of ${all} ticked`,
});

export const TONIGHT_COPY = Object.freeze({
  line: (title: string) => `Tonight: ${title}`,
  by: (name: string) => `From ${name}’s dinners`,
  byYou: 'From your dinners',
});
