// User-facing copy for the coaches (C-14 Coaches, C-14 Trainer thread, C-09 Auto private thread;
// Physio and Sleep, PRD-003 US-304),
// word for word as the frames have them where they have them. Auto's line differs from the frame on
// purpose: a private turn is given nothing about the group (docs/api.md), so Auto does not "know
// the table" there.

import type { Coach } from './coaches';
import { deviceWord } from '../layout/device';

export const COACH_NAME: Readonly<Record<Coach, string>> = Object.freeze({
  auto: 'Auto',
  trainer: 'Trainer',
  chef: 'Chef',
  physio: 'Physio',
  sleep: 'Sleep',
});

/** C-14: each coach's one line on the Coaches place. */
export const COACH_LINE: Readonly<Record<Coach, string>> = Object.freeze({
  auto: 'Your coach. Writes Sunday’s round-up.',
  trainer: 'Sessions, form, and working round a sore knee.',
  chef: 'Food that fits the week. Tell it what’s in the fridge.',
  physio: 'Warming up, mobility, and easing back after a layoff. Not medical.',
  sleep: 'Winding down, and sleep in the first weeks off the drink. Not medical.',
});

/** How many coaches, in words, as the Coaches place's line says it. */
const COUNT_WORDS: Readonly<Record<number, string>> = Object.freeze({
  3: 'Three',
  4: 'Four',
  5: 'Five',
});

export const COACHES_COPY = Object.freeze({
  /** "Five AI coaches, one to one. …": as many as the server has (PRD-003 US-304). */
  lead: (count: number) =>
    `${COUNT_WORDS[count] ?? String(count)} AI coaches, one to one. Nothing you say here shows in Group.`,
  ai: 'AI',
  knows: 'What Auto knows about me',
  things: (count: number) => `${count} ${count === 1 ? 'thing' : 'things'}`,
});

export const THREAD_COPY = Object.freeze({
  private: 'AI · private',
  privateLine: 'Private: the group never sees this.',
  today: 'Today',
  writtenByAi: (time: string) => `Written by AI · ${time}`,
  messageTo: (name: string) => `Message ${name}`,
  send: 'Send',
  /** The one fixed sentence for a reply that failed or was cut off (docs/api.md, Streams). */
  couldNotReply: 'The coach could not reply this time.',
  cutOff: 'The reply was cut off.',
  heldBack: 'That reply was held back.',
  writing: (name: string) => `${name} is writing…`,
  empty: (name: string) => `Ask ${name} anything. It starts fresh on a new ${deviceWord()}.`,
  tryAgain: 'Try again',
  /** What VoiceOver reads for a reply that can be reported: "Trainer, Swim instead., 07:42". */
  replyLabel: (name: string, text: string, time: string) => `${name}, ${text}, ${time}`,
  stillAnswering: (name: string) => `${name} is still answering. Send it when that reply is done.`,
});
