// User-facing copy for the picture of the week (PRD-004 US-407): what is drawn on it, what the sheet
// says round it, and what VoiceOver and TalkBack hear for it. The words on the picture are the
// person's own ("My week"), since they are the one sharing it.

import { APP_NAME } from '../brand/strings';
import { deviceWord } from '../layout/device';

const count = (value: number, one: string, other: string) => (value === 1 ? one : other);

/** On the picture. */
export const PICTURE_COPY = Object.freeze({
  finished: 'My week, wrapped',
  soFar: 'My week so far',
  of: (score: number, outOf: number) => `${score} of ${outOf}`,
  score: 'Week score',
  sessions: (value: number) => count(value, 'session', 'sessions'),
  dryDays: (value: number) => count(value, 'dry day', 'dry days'),
  crown: 'Holds the crown',
  race: 'My season, week by week',
  /** The race in words: "Week scores so far this season: 9, 12, no score, 10." */
  raceSays: (scores: readonly (number | null)[]) =>
    `Week scores this season: ${scores.map((score) => score ?? 'no score').join(', ')}`,
  sessionsSay: (value: number, days: readonly string[]) =>
    days.length === 0
      ? `${value} ${count(value, 'session', 'sessions')}`
      : `${value} ${count(value, 'session', 'sessions')}: ${days.join(', ')}`,
  label: (parts: readonly string[]) => `${parts.join('. ')}.`,
});

/** Round the picture: the sheet, Today's card and Me's button. */
export const WRAPPED_COPY = Object.freeze({
  title: 'Your week, wrapped',
  soFarTitle: 'Share your week so far',
  todayBody: 'A picture of your week to share. It shows only what your group already sees.',
  open: 'See it',
  lead: 'This is what you’ll share. It shows only what your group already sees of you.',
  shape: 'The picture’s shape',
  square: 'Square',
  tall: 'Tall',
  showGroup: 'Show the group’s name',
  share: 'Share',
  close: 'Close',
  loading: 'Loading your week…',
  failed: 'The picture wasn’t shared. Try again.',
  noBoards: `The boards aren’t on this ${deviceWord()} yet, so dry days, the crown and your season line are left out.`,
  nothingTitle: 'Nothing to put on it',
  nothingMessage:
    'The picture shows only what your group sees of you, and right now that’s nothing. You choose what they see.',
  openSharing: 'What the group sees',
  /** The share sheet's own title, where the phone shows one. */
  dialogTitle: `My week in ${APP_NAME}`,
});
