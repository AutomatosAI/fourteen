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
  /** While the person has stepped back (US-302): the switches are kept, the group sees none of it. */
  steppedBackNote:
    'You’ve stepped back, so the group sees none of this. Your switches are kept for when you come back.',
});

/** Step back (US-302): the row in Settings, its sheet, and the line on Boards. */
export const STEP_BACK_COPY = Object.freeze({
  row: 'Step back',
  /** With several groups (PRD-003 US-301): the group Step back is about. */
  inGroup: (group: string) => `In ${group}`,
  rowLine: 'Off the boards, still in the chat. Nobody is told.',
  rowOn: 'On. You’re off the boards, still in the chat.',
  title: 'Step back',
  lead: 'Off the boards, still in the chat. Nobody is told.',
  switchTitle: 'Step back in this group',
  lines: Object.freeze([
    'You’re on no board and hold no crown. Your check-ins, plans and dry days are on nobody else’s timeline.',
    'You’re not told about the race: no check-ins, plans or nudges. Mentions, messages, the pint button and the round-up still reach you.',
    'To everyone else it looks just like keeping your check-ins and dry days private.',
    'Your own Today, week and month carry on. Come back any time and everything is as you left it.',
  ]),
  done: 'Done',
  boardsTitle: 'You’ve stepped back',
  boardsLine: 'You’re off the boards and still in the chat. Your own week carries on.',
  comeBack: 'Come back',
});
