// User-facing copy for "training now" (PRD-004 US-413).

export const TRAINING_NOW_COPY = Object.freeze({
  /** On Today's plan card: "Training now: Tom". */
  line: (names: string) => `Training now: ${names}`,
  /** Beside it, while the card asks about tomorrow. */
  imInToday: 'I’m in today',
  youreIn: 'You’re in today.',
});

/** The switch for each group in What the group sees, off until the person turns it on. */
export const TELL_ON_START_COPY = Object.freeze({
  title: 'Tell the group when I start a workout',
  /** The push, word for word as the server writes it, with the person's own name. */
  detail: (name: string | null) =>
    `The others get “${name ?? 'Your name'} is training now. Join in?”, once in 3 hours at most. It’s on their Today for 90 minutes.`,
  needsCheckIns: 'Nothing is sent while Check-ins is off.',
});

/** The switch in Notifications. */
export const FRIENDS_TRAINING_COPY = Object.freeze({
  title: 'Friends training now',
  detail: 'A notification when someone in your group starts a workout and tells the group.',
});
