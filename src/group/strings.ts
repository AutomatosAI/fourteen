// User-facing copy for groups (one strings module per feature): start or join, starting a group,
// joining with a code, the Group place and Group settings, word for word as the frames have them
// (C-05, C-GS, C-Edge) where a frame draws the screen. Nothing jokes about a body, weight or a slip.

import { APP_NAME } from '../brand/strings';
import { NAME_COPY } from '../onboarding/strings';

export const SEASON_COPY = Object.freeze({
  months: Object.freeze([
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ]),
  span: (from: string, to: string) => `${from} to ${to}`,
  /** Group settings' line under the group's name. */
  seasonLine: (span: string) => `Season: ${span}`,
});

/** C-05 Start or join. */
export const START_OR_JOIN_COPY = Object.freeze({
  title: 'Start or join',
  lead: `${APP_NAME} works in a private group. Start one, or join a friend’s.`,
  start: 'Start a group',
  startSummary: 'Name it, then send the invite.',
  join: 'I have a code',
  joinSummary: 'Six characters, from a friend.',
});

/** C-05 Start a group: steps 1 to 3. */
export const START_COPY = Object.freeze({
  step: (step: number) => `Step ${step} of 3`,
  nameTitle: 'Name your group',
  nameLabel: 'Group name',
  namePlaceholder: 'January, lads',
  nameHelper: 'Your friends see this name.',
  nameNeeded: 'Give the group a name.',
  nameTooLong: 'Up to 40 characters.',
  nameOneLine: 'Keep the name on one line.',
  next: 'Next',
  seasonTitle: 'The season',
  forfeitLabel: 'The forfeit',
  forfeitPlaceholder: 'Last place cooks dinner on 1 February.',
  forfeitHelper: 'One line. Everyone sees it all season.',
  forfeitTooLong: 'Up to 120 characters.',
  forfeitOneLine: 'Keep the forfeit on one line.',
  targetsTitle: 'Targets for the group',
  groupSees: 'The group sees this',
  sessions: 'Sessions',
  dryDays: 'Dry days',
  targetsNote:
    'Three sessions a week each, and every day dry. The targets grow as friends join. You can change them in Group settings.',
  inviteTitle: 'Send the invite',
  done: 'Done',
  starting: 'Starting your group…',
});

/** The invite, wherever it is drawn (step 3, Group settings). */
export const INVITE_COPY = Object.freeze({
  codeLabel: (code: string) => `Invite code ${code}`,
  life: (days: number) => (days >= 7 ? 'Works for 7 days.' : lifeLeft(days)),
  holds: 'A group holds up to 20.',
  share: 'Share the invite',
  cancel: 'Cancel the invite',
  makeNew: 'Make a new invite',
  none: 'No invite is open. Make one to bring friends in.',
  noneForMember: 'No invite is open. Ask the owner for one.',
  /** The text the share sheet sends: the share sheet's own Copy copies it. */
  shareText: (groupName: string, code: string, link: string) =>
    `Join ${groupName} on ${APP_NAME}: ${link}\nOr type the code ${code} in the app.`,
  making: 'Making the invite…',
  copyCode: 'Copy code',
  sharePicture: 'Share as a picture',
});

/** The invite card (C-19): a picture of the group's name and the inviter's own shared numbers. */
export const INVITE_CARD_COPY = Object.freeze({
  tag: 'Private group · by invite',
  joinMe: 'Join me.',
  dryDays: (days: number) => (days === 1 ? '1 day dry' : `${days} days dry`),
  sessions: (count: number) => (count === 1 ? '1 session in' : `${count} sessions in`),
  codeLine: (code: string) => `Code ${code}`,
  sheetTitle: 'Your invite card',
  sheetLead: 'Only what the group already sees: your dry days and sessions this season.',
  share: 'Share',
  close: 'Close',
  label: (groupName: string, line: string, name: string, code: string) =>
    `${APP_NAME} invite card. ${groupName}. ${line} ${name}. Code ${code}.`,
});

/** What the invite's own actions say when they finish or fail. */
export const INVITE_NOTES = Object.freeze({
  shareFailed: 'The share sheet didn’t open. Try again.',
  cancelled: 'The invite is cancelled. The old code no longer works.',
  renewed: 'A new invite is ready. The old code no longer works.',
  copied: 'Code copied.',
  copyFailed: 'The code didn’t copy. Try again.',
  pictureFailed: 'The picture didn’t share. Try again, or share the invite as text.',
});

function lifeLeft(days: number): string {
  if (days <= 0) return 'Works for less than a day more.';
  return days === 1 ? 'Works for 1 more day.' : `Works for ${days} more days.`;
}

/** C-05 Join with code. */
export const JOIN_COPY = Object.freeze({
  title: 'I have a code',
  /** After 409 name_taken: the person picks another name and the same code is tried again. */
  newName: 'Another name',
  renameAndJoin: 'Use this name and join',
  codeLabel: 'Six characters',
  codeShort: 'A code has six characters.',
  codeCharacters: 'Codes never use 0, O, 1, I or L. Check the code and try again.',
  find: 'Find the group',
  checking: 'Checking the code…',
  /** "Tom, Bob, Sean and Declan are in." */
  areIn: (names: string) => `${names} are in.`,
  /** "Tom is in." */
  isIn: (name: string) => `${name} is in.`,
  /** "Tom started it." */
  startedIt: (name: string) => `${name} started it.`,
  /** The owner alone: "Tom started it. No one else is in yet." */
  onlyOwner: (name: string) => `${name} started it. No one else is in yet.`,
  /** When the names are not given: "4 people are in." */
  peopleIn: (people: number) => (people === 1 ? '1 person is in.' : `${people} people are in.`),
  join: (groupName: string) => `Join ${groupName}`,
  /** The season to come while the current one runs: "Next season: 1 to 31 January". */
  nextSeason: (span: string) => `Next season: ${span}`,
  full: 'This group is full. A group holds up to 20.',
});

/** What a refusal from the server says, by its code (docs/api.md). */
export const GROUP_REFUSALS = Object.freeze({
  inviteNotFound:
    'It might be old, or the invite has been used up. Ask whoever sent it for a fresh code.',
  groupFull: 'That group is full: a group holds up to 20. Ask the owner, or start your own.',
  alreadyInGroup: 'You’re already in this group.',
  /** 409 too_many_groups (PRD-003 US-301). */
  tooManyGroups: 'You’re in five groups, the most there can be. Leave one, then try again.',
  limitReached: 'Too many tries. Wait a minute, then try again.',
  nameRequired: 'Add your name first: your friends see it beside your numbers.',
  ownerOnly: 'Only the owner can change that.',
  nameTaken: NAME_COPY.taken,
  noGroup: 'You’re not in a group any more.',
  seasonOverlaps: 'Those dates share a day with another season. Pick other dates.',
  seasonWaiting: 'A season is already to come. Change its dates instead.',
  seasonStarted: 'That season has started, so its dates stay as they are.',
  seasonNotFound: 'That season isn’t there any more. Go back and look again.',
  seasonDatePassed:
    'The date has moved on since this opened, so the dates have moved too. Check them and try again.',
  seasonEnded: 'That season has ended, so it stays as it was.',
});

/** When a season starts and how long it runs (PRD-002 US-201): step 2 and Group settings. */
export const SEASON_PICK_COPY = Object.freeze({
  startLabel: 'When it starts',
  lengthLabel: 'How long it runs',
  starts: Object.freeze({ first: 'Today', monday: 'Next Monday', newYear: '1 January' }),
  lengths: Object.freeze({
    twoWeeks: '2 weeks',
    fourWeeks: '4 weeks',
    month: 'The month',
    eightWeeks: '8 weeks',
  }),
  /** "15 December to 11 January · 28 days". */
  dates: (span: string, days: number) => `${span} · ${days} days`,
});

/** The owner's seasons (PRD-002 US-201): the warm-up, the next season and changing the dates. */
export const SEASON_ACTIONS_COPY = Object.freeze({
  card: 'Seasons',
  /** Above the next season's targets and forfeit: "From 1 January". */
  from: (day: string) => `From ${day}`,
  warmUp: 'Start a warm-up now',
  warmUpSummary: (span: string) => `${span}, until the season starts`,
  warmUpTitle: 'Start a warm-up now?',
  warmUpBody: (span: string) =>
    `A warm-up runs ${span}. The targets are proposed and there’s no forfeit. Everyone starts at nothing again when the season begins.`,
  warmUpConfirm: 'Start the warm-up',
  next: 'Next season',
  addNext: 'Add the next season',
  nextTitle: 'The next season',
  add: 'Add the season',
  changeDates: 'Change the dates',
  changeTitle: 'Change the dates',
  saveDates: 'Save the dates',
  notNow: 'Not now',
  /** Read by VoiceOver on a row that opens a sheet. */
  opensHint: 'Opens the dates',
});

/** C-Edge That link goes nowhere. */
export const NOWHERE_COPY = Object.freeze({
  linkTitle: 'That link goes nowhere',
  codeTitle: 'That code goes nowhere',
  body: GROUP_REFUSALS.inviteNotFound,
  haveCode: 'I have a code',
  today: 'Go to Today',
});

/** The Group place while the chat is not here yet (C-10's header). */
export const GROUP_PLACE_COPY = Object.freeze({
  noGroupTitle: 'You’re not in a group yet',
  noGroupMessage: `${APP_NAME} works in a private group. Start one, or join a friend’s.`,
  /** Data kept on screen after a refresh failed (rule 6.4). */
  outOfDate: 'This may be out of date: we couldn’t reach the server just now.',
});

/** C-GS Group settings, the owner's and a member's. */
export const GROUP_SETTINGS_COPY = Object.freeze({
  title: 'Group settings',
  back: 'Group',
  youOwn: 'You’re the owner',
  theGroup: 'The group',
  youStarted: 'You started it',
  startedBy: (name: string) => `${name} started it`,
  targets: 'Targets for the season',
  sessionsNote: 'Three a week each',
  dryDaysNote: 'Every day dry, each',
  ownNumber: 'Set by the owner',
  grows: 'The targets grow as friends join.',
  forfeit: 'Forfeit',
  noForfeit: 'No forfeit this season.',
  noForfeitNext: 'No forfeit for that season.',
  tapToChange: 'Tap to change',
  setBy: (name: string) => `Set by ${name}`,
  members: (count: number) => `Members · ${count} of 20`,
  youOwner: 'You · owner',
  owner: 'Owner',
  you: 'You',
  invite: 'Invite',
  banter: 'Banter level · owner only',
  banterLabel: 'Banter level',
  banterNote: 'How hard Auto goes in the round-up. Never about bodies or slips.',
  banterLevels: Object.freeze({ gentle: 'Gentle', banter: 'Banter', merciless: 'Merciless' }),
  /** C-GS "For you": the person's own choices about this group. */
  forYou: 'For you',
  mute: 'Mute this group',
  muteDetail: (group: string) => `No pushes from ${group}. Everything still shows here.`,
  /** The owner's member row, read by VoiceOver: what a tap on it does. */
  removeHint: (name: string) => `Opens Remove ${name}`,
});

/** The owner's edits (sheets over Group settings). */
export const GROUP_EDIT_COPY = Object.freeze({
  sessionsTitle: 'Sessions for the season',
  dryDaysTitle: 'Dry days for the season',
  numberLabel: 'Target',
  numberHelper: 'A whole number for the whole group.',
  numberInvalid: 'Enter a whole number from 1 to 1840.',
  useProposed: 'Use the proposed number',
  forfeitTitle: 'The forfeit',
  forfeitHelper: START_COPY.forfeitHelper,
  save: 'Save',
  saving: 'Saving…',
});

/** Rule 6.4's named states for the screens that read a group. */
export const GROUP_STATE_COPY = Object.freeze({
  loading: 'Loading your group…',
  offlineTitle: `Can’t reach ${APP_NAME}`,
  offlineMessage: 'Nothing is lost. Try again when you have a signal.',
});

/** More than one group (PRD-003 US-301): the switcher, its sheet, and each choice's group. */
export const GROUPS_COPY = Object.freeze({
  /** The switcher at the top of Today, Group and Boards, read by VoiceOver. */
  switchLabel: (name: string) => `${name}, change group`,
  switchHint: 'Lists your groups',
  sheetTitle: 'Your groups',
  onScreen: 'Showing now',
  news: 'Something new in the chat',
  open: (name: string) => `Open ${name}`,
  startAnother: 'Start another group',
  startAnotherSummary: 'Name it, then send the invite.',
  joinWithCode: 'Join with a code',
  joinSummary: 'Six characters, from a friend.',
  /** Group settings' row, for everyone. */
  startOrJoin: 'Start or join another group',
  /** In place of start and join at five groups. */
  atMost: 'You’re in five groups, the most there can be. Leave one to start or join another.',
  /** Which group a choice is about, with several. */
  forGroup: (name: string) => `For ${name}`,
  goesTo: (name: string) => `Goes to ${name}`,
  change: 'Change',
  changeLabel: (name: string) => `Goes to ${name}. Change the group`,
  pickTitle: 'Which group?',
  sharedIn: (names: string) => `Shared in ${names}`,
});
