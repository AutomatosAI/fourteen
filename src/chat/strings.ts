// User-facing copy for the group chat (C-10 Group, C-10 Group mention, C-11 Sunday round-up,
// Components 2), word for word as the frames have them where they have them, "them" for the
// frame's "him" (the app knows nobody's gender). Every event line's words are the app's: the server
// sends data only.

export const CHAT_COPY = Object.freeze({
  /** "4 friends · Auto, Trainer, Chef": the coaches' names as the server has them (US-304). */
  friends: (count: number, coaches: readonly string[]) =>
    `${count} ${count === 1 ? 'friend' : 'friends'} · ${coaches.join(', ')}`,
  settings: 'Group settings',
  /** C-10 Group muted: the chip in the header while the person has muted the group. */
  muted: 'Muted',
  messageTo: (group: string) => `Message ${group}`,
  removed: 'This message was removed.',
  /** A writer who was erased, or an agent that is none of the coaches. */
  someone: 'Someone',
  /** A coach this build does not know the name of (one added after it). */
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
  /** US-307: a coach writing in the group, seen by everyone: "Chef is answering…". */
  answering: (names: string, many: boolean) => `${names} ${many ? 'are' : 'is'} answering…`,
  mentionTitle: 'Mention someone',
  /** A quoted message by someone the reader blocked: no text, no name. */
  hiddenQuote: 'Hidden message',
  /** A quoted message: "Bob: Who's in for Saturday?". */
  quote: (name: string, text: string) => `${name}: ${text}`,
  /** C-10 Group long-press: a friend's message. */
  report: 'Report',
  /** The person's own message, as VoiceOver names its writer. */
  you: 'You',
  /** What VoiceOver reads for a message that has actions: "Bob, Who's in for Saturday?, 07:42". */
  messageLabel: (name: string, text: string, time: string) => `${name}, ${text}, ${time}`,
  mentionNote: Object.freeze({
    auto: 'Coach · AI',
    trainer: 'Training · AI',
    chef: 'Food · AI',
    physio: 'Mobility · AI',
    sleep: 'Sleep · AI',
  }),
});

export const EVENT_COPY = Object.freeze({
  checkedIn: (name: string, type: string, minutes: number) =>
    `${name} checked in: ${type}, ${minutes} min.`,
  selfReported: ' Self-reported.',
  pint: (name: string) => `${name} is thinking about a pint. Talk them out of it.`,
  joined: (name: string) => `${name} joined the group.`,
  left: (name: string) => `${name} is no longer in the group.`,
  crownOne: (name: string, week: number) => `${name} takes the crown for week ${week}.`,
  crownShared: (names: string, week: number) => `${names} share the crown for week ${week}.`,
  crownNone: (week: number) => `Nobody took the crown for week ${week}.`,
  /** A season the owner added has begun (PRD-002 US-201): "A new season has started: 15 to 31 December." */
  season: (span: string) => `A new season has started: ${span}. Everyone starts at nothing.`,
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
