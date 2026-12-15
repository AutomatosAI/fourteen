// User-facing copy for the week's challenge (PRD-002 US-206). For bragging rights only: nothing
// here scores, and dry days are never a challenge.

import type { ChallengeKind } from '../today/schemas';

export const CHALLENGE_NAME: Readonly<Record<ChallengeKind, string>> = Object.freeze({
  early_bird: 'Early bird',
  lunch_break: 'Lunch break',
  weekend_double: 'Weekend double',
  mix_it_up: 'Mix it up',
  long_one: 'The long one',
  four_days: 'Four days',
  back_to_back: 'Back to back',
  out_the_door: 'Out the door',
  everyone_trains: 'Everyone trains',
});

export const CHALLENGE_HOW: Readonly<Record<ChallengeKind, string>> = Object.freeze({
  early_bird: 'Two sessions that start before 08:00.',
  lunch_break: 'Two sessions that start between 11:30 and 14:00.',
  weekend_double: 'A session on Saturday and one on Sunday.',
  mix_it_up: 'Three different kinds of session.',
  long_one: 'One session of an hour or more.',
  four_days: 'Sessions on four different days.',
  back_to_back: 'Sessions on two days running.',
  out_the_door: 'Two sessions out of a run, a walk or a cycle.',
  everyone_trains: 'Everyone in the group trains at least once.',
});

export const CHALLENGE_COPY = Object.freeze({
  eyebrow: 'This week’s challenge',
  until: (day: string) => `Until ${day}`,
  bragging: 'For bragging rights. It doesn’t score.',
  you: (done: number, target: number) => `You: ${done} of ${target}`,
  youMet: 'You’ve done it.',
  group: (done: number, target: number) => `The group: ${done} of ${target}`,
  groupMet: 'The group has done it.',
  doneBy: (names: string) => `Done by ${names}`,
  you_: 'you',
  swap: 'Swap for another',
  swapped: 'Swapped. Here’s this week’s challenge.',
  settled: 'Someone has done it already, so it stays.',
  ownerOnly: 'Only the group’s owner can swap it.',
  /** Me's tile (C-15). */
  tile: 'Challenges done',
});

/** The chat's lines (event lines `challenge_set`, `challenge_done`). */
export const CHALLENGE_LINE_COPY = Object.freeze({
  set: (name: string) => `This week’s challenge: ${name}.`,
  done: (member: string, name: string) => `${member} did this week’s challenge: ${name}.`,
  groupDone: (name: string) => `The group did this week’s challenge: ${name}.`,
});
