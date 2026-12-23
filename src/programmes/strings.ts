// User-facing copy for programmes (PRD-004 US-411, US-412). Nothing here talks of calories, weight
// or bodies (R9), and nothing promises a result.

import type { AddedLinesCopy } from '../consent/strings';
import { deviceWord } from '../layout/device';

const counted = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

export const PROGRAMME_COPY = Object.freeze({
  /** Workouts' section. */
  section: 'Programmes',
  sectionLine: 'A few weeks of sessions from Trainer that step up as you do them.',
  ask: 'Ask Trainer for a programme',
  full: 'You have 5 programmes: the most there can be. Delete one to ask for another.',
  loading: 'Loading your programmes…',
  outOfDate: `Showing the programmes this ${deviceWord()} holds. They update when you’re back online.`,
  couldNotRead: 'Your programmes didn’t load.',
  tryAgain: 'Try again',
  weeks: (count: number) => counted(count, 'week', 'weeks'),
  sessions: (count: number) => counted(count, 'session', 'sessions'),
  next: (title: string) => `Next: ${title}`,
  // the ask
  askTitle: 'Ask for a programme',
  askLead: 'Pick how long and how often. Trainer writes sessions you go round in turn.',
  howManyWeeks: 'How many weeks',
  howOften: 'Sessions a week',
  send: 'Ask Trainer',
  writing: 'Trainer is writing your programme. It can take a few minutes: stay on this screen.',
  couldNot: 'Trainer couldn’t make a programme this time. Ask again?',
  long: 'That’s a bit long. Keep it to one short line.',
  characters: 'Keep it to one line of ordinary text.',
  readFirst: 'Read it through before you keep it.',
  keep: 'Keep this programme',
  askAgain: 'Ask again',
  kept: 'Kept in your programmes.',
  // one programme
  position: (number: number, total: number) => `Session ${number} of ${total}`,
  nextSession: 'Next session',
  open: 'Open the programme',
  step: (number: number, total: number) => `Step ${number} of ${total}`,
  week: (number: number, total: number) => `Week ${number} of ${total}`,
  notStarted: 'Not started yet',
  over: (weeks: number) =>
    `Your ${counted(weeks, 'week is', 'weeks are')} up. Carry on as long as you like, or ask Trainer for another.`,
  notDone: 'Not done yet',
  lastDone: (day: string) => `Last done ${day}`,
  moreReps: (count: number) => counted(count, 'more rep', 'more reps'),
  moreSeconds: (count: number) => counted(count, 'more second', 'more seconds'),
  eachStep: (gains: string) => `Each step adds ${gains} a move.`,
  extraRound: (steps: string) => `An extra round from step ${steps}.`,
  stepRule:
    'Finish a session with no move skipped and it goes up a step, once a week at most. Otherwise it stays where it is.',
  onThisPhone: `Your steps are kept on this ${deviceWord()} only. Nobody else sees them.`,
  start: 'Start',
  startNamed: (title: string) => `Start ${title}`,
  showMoves: 'Show the moves',
  showMovesOf: (title: string) => `Show the moves in ${title}`,
  hideMoves: 'Hide the moves',
  hideMovesOf: (title: string) => `Hide the moves in ${title}`,
  back: 'Step back',
  backNamed: (title: string) => `Step ${title} back`,
  backTitle: (title: string) => `Step “${title}” back?`,
  backBody: (step: number) =>
    `It goes back to step ${step}. A session goes up once a week at most, so it may be next week before it steps up again.`,
  backConfirm: 'Step back',
  backCancel: 'Leave it',
  steppedBack: 'Stepped back.',
  remove: 'Delete',
  removeTitle: (title: string) => `Delete “${title}”?`,
  removeBody: 'The programme goes, and so do your steps in it.',
  removeConfirm: 'Delete',
  removeCancel: 'Keep it',
  removed: 'Deleted.',
  report: 'Report this',
  notFound: 'That programme isn’t there any more.',
  toWorkouts: 'Back to Workouts',
  failed: 'That didn’t work. Try again.',
});

/** Round the lines a person has not agreed to yet, before Trainer is asked or a draft is kept. */
export const PROGRAMME_CONSENT_COPY: AddedLinesCopy = Object.freeze({
  title: 'Before you carry on',
  intro: 'Programmes are new, so we added these lines to what you agreed to:',
  agree: 'Agree and carry on',
  notNow: 'Not now',
});
