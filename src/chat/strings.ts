// User-facing copy for the group chat (C-10 Group, C-10 Group mention, C-11 Sunday round-up,
// Components 2), word for word as the frames have them where they have them, "them" for the
// frame's "him" (the app knows nobody's gender). Every event line's words are the app's: the server
// sends data only.

export const CHAT_COPY = Object.freeze({
  friends: (count: number) =>
    `${count} ${count === 1 ? 'friend' : 'friends'} · Auto, Trainer, Chef`,
  settings: 'Group settings',
  messageTo: (group: string) => `Message ${group}`,
  removed: 'This message was removed.',
  /** A writer who was erased, or an agent that is none of the three coaches. */
  someone: 'Someone',
  someCoach: 'A coach',
  sending: 'Sending',
  notSent: 'Not sent',
  tryAgain: 'Try again',
  older: 'Show earlier',
  loading: 'Loading the chat…',
  empty: 'Nothing here yet',
  emptyNote: 'Say hello, or @ a coach.',
  missing: 'Some messages couldn’t be read just now. They’ll show when they can.',
  stopped: 'The room was busy, so not every coach answered. Try again in a moment.',
  mentionTitle: 'Mention someone',
  mentionNote: Object.freeze({ auto: 'Coach · AI', trainer: 'Training · AI', chef: 'Food · AI' }),
});

export const EVENT_COPY = Object.freeze({
  checkedIn: (name: string, type: string, minutes: number) =>
    `${name} checked in: ${type}, ${minutes} min.`,
  selfReported: ' Self-reported.',
  pint: (name: string) => `${name} is thinking about a pint. Talk them out of it.`,
  joined: (name: string) => `${name} joined the group.`,
  crownOne: (name: string, week: number) => `${name} takes the crown for week ${week}.`,
  crownShared: (names: string, week: number) => `${names} share the crown for week ${week}.`,
  crownNone: (week: number) => `Nobody took the crown for week ${week}.`,
});

/** C-11: the round-up card. */
export const ROUND_UP_COPY = Object.freeze({
  title: (week: number, day: string) => `Week ${week} round-up · ${day}`,
  holdsCrown: 'Holds the crown',
  mostImproved: 'Most improved',
  you: 'You',
  scores: 'Week scores',
  outOf: (outOf: number) => `Out of ${outOf}`,
  name: 'Name',
  dry: 'Dry',
  sessions: 'Sessions',
  score: 'Score',
  dryDays: 'Dry days',
  onCourse: 'On course',
  behind: 'Behind the pace',
  row: (name: string, dry: number, sessions: number, score: number) =>
    `${name}: dry ${dry}, sessions ${sessions}, score ${score}`,
});
