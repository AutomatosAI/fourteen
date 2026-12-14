// User-facing copy for What the group sees (US-117), word for word as the frame has it where the
// frame draws the words.

export const SHARING_COPY = Object.freeze({
  title: 'What the group sees',
  /** Settings' row. */
  row: 'What the group sees',
  rowSummary: 'Check-ins, dry days, telling the group',
  intro: 'Your own numbers are always yours. These switches say what your group sees of them.',
  checkIns: 'Check-ins',
  checkInsDetail: 'On the timeline and the boards',
  dryDays: 'Dry days',
  dryDaysDetail: 'On the boards and in the round-up',
  tellOnCheckIn: 'Tell the group when I check in',
  tellOnCheckInDetail: 'A notification to the others when you check in.',
  tellNeedsCheckIns: 'Nothing is sent while Check-ins is off.',
  offTheScoreBoard: 'While this is off you’re off the score board and can’t hold the crown.',
  friendSees: 'A friend sees',
  /** The preview of a check-in line: "Tom checked in: a run, 45 min.". */
  checkInLine: (name: string) => `${name} checked in: a run, 45 min.`,
  /** The preview of the dry days a friend sees on the board: "Tom: 12 dry days so far.". */
  dryDaysLine: (name: string, days: number) =>
    `${name}: ${days} ${days === 1 ? 'dry day' : 'dry days'} so far.`,
  /** What the preview names the person before their name is read. */
  you: 'You',
  notShared: 'Nothing. It’s only yours.',
  loading: 'Reading your switches…',
});
