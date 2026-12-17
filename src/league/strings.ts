// User-facing copy for leagues (PRD-004 US-408, US-409). A week with no score says "No score yet"
// and never why, who or how many: the other groups read the same table. A league's and a team's
// name are people's own words, so a sentence never leans on how one begins ("the league Office Cup").

import { APP_NAME } from '../brand/strings';

const count = (value: number, one: string, other: string) =>
  `${value} ${value === 1 ? one : other}`;

export const LEAGUE_COPY = Object.freeze({
  /** The two views of Boards. */
  viewLabel: 'Boards to show',
  group: 'Your group',
  league: 'League',
  loading: 'Reading the league…',
  outOfDate: 'The league as this phone last had it. It updates when you’re back online.',

  noneTitle: 'No league yet',
  noneOwner:
    'Groups play as teams for a few weeks. Each team’s score is the average of the people who count themselves in.',
  noneMember:
    'Groups can play each other as teams for a few weeks. Your group’s owner can start a league, or join one with a code.',
  start: 'Start a league',
  startAnother: 'Start another league',
  join: 'Join with a code',

  startsOn: (date: string) => `Starts on ${date}`,
  weekOf: (week: number, weeks: number) => `Week ${week} of ${weeks}`,
  ended: (weeks: number) => `Finished · ${count(weeks, 'week', 'weeks')}`,
  wonBy: (names: string, total: string, shared: boolean) =>
    `${names} ${shared ? 'shared' : 'won'} it, on ${total}${shared ? ' each' : ''}.`,
  endedNote: 'This table stays here until your group starts or joins another league.',
  alone: 'Just your group so far. Share the code with another group’s owner.',
  aloneMember: 'Just your group so far. Other groups join with a code from the owner.',

  table: 'The table',
  yourTeam: 'Your group',
  crowns: (won: number) => count(won, 'crown', 'crowns'),
  /** What a row says to VoiceOver and TalkBack: "Rank 1, Lisbon Runners, your group, 19.8 in total". */
  rowLabel: (rank: number, name: string, notes: readonly string[], total: string) =>
    [`Rank ${rank}`, name, ...notes, `${total} in total`].join(', '),
  rowHint: 'Opens what you can do about this team',
  how: 'A week is out of 14: the average of the people who count themselves in. A week with no score adds nothing.',

  weeks: 'Week by week',
  weekTitle: (week: number, date: string) => `Week ${week} · from ${date}`,
  noScore: 'No score yet',
  tookCrown: 'Took the crown',
  weeksNone: 'Each team’s weeks show here once the first one begins.',
  chartHint: 'Tap or drag along the chart to see a week.',
  /** "Week by week, out of 14: 2 weeks. Lisbon Runners: 10.5, 9.3." */
  chartSummary: (weeks: number, lines: readonly string[]) =>
    [`Week by week, out of 14: ${count(weeks, 'week', 'weeks')}`, ...lines].join('. '),
  chartLine: (name: string, scores: readonly string[]) => `${name}: ${scores.join(', ')}`,
  chartPicked: (week: number, scores: readonly string[]) => `Week ${week}: ${scores.join(', ')}`,
  scoreLabel: (name: string, score: string, crown: boolean) =>
    [name, score, ...(crown ? ['took the crown'] : [])].join(', '),
});

/** The owner's part: the code, starting, joining, leaving and taking a team out. */
export const LEAGUE_OWNER_COPY = Object.freeze({
  codeTitle: 'The league’s code',
  codeLabel: (code: string) => `League code ${code}`,
  codeNote:
    'For another group’s owner. It works for 7 days, or until the first week is final. A league holds up to 8 groups.',
  share: 'Share the code',
  copy: 'Copy code',
  /** Sent as text through the phone's own share sheet. */
  shareText: (league: string, code: string) =>
    `Bring your group into the league ${league} on ${APP_NAME}. If you own your group, open Boards, then League, choose Join with a code and type ${code}.`,
  shareFailed: 'The share sheet didn’t open. Try again.',
  copied: 'Code copied.',
  copyFailed: 'The code didn’t copy. Try again.',

  startTitle: 'Start a league',
  name: 'Its name',
  namePlaceholder: 'Office Cup',
  nameHelper: 'Every group in it sees this name.',
  nameNeeded: 'Give the league a name.',
  nameTooLong: 'Up to 40 characters.',
  nameOneLine: 'Keep the name on one line.',
  length: 'How long',
  weeks: (weeks: number) => `${weeks} weeks`,
  starts: 'When it starts',
  startChoices: Object.freeze({ this_week: 'This week', next_week: 'Next Monday' }),
  startNote:
    'The other groups see your group’s name, its team score each week, its total and its crowns. Never a name or a figure of anyone in it.',
  startGo: 'Start the league',

  joinTitle: 'Join a league',
  joinLead: 'Type the code the other group’s owner sent you.',
  joinCode: 'Six characters',
  codeShort: 'A code has six characters.',
  codeCharacters: 'Codes never use 0, O, 1, I or L. Check the code and try again.',
  joinGo: 'Join the league',

  leave: 'Leave the league',
  leaveTitle: (league: string) => `Leave ${league}?`,
  leaveBody:
    'Your group goes from the table, and everyone in it stops counting. The other groups aren’t told.',
  leaveGo: 'Leave the league',
  left: 'Your group is out of the league.',

  takeOut: 'Take out of the league',
  takeOutNote: 'Only the owner of the group that runs the league can do this.',
  takeOutTitle: (team: string) => `Take ${team} out?`,
  takeOutBody:
    'They go from the table and can’t join this league again. The league’s code changes, so the old one stops working.',
  takeOutGo: 'Take them out',
  takenOut: 'They’re out of the league.',

  report: 'Report this team’s name',
  cancel: 'Cancel',
  close: 'Close',

  /** Group settings' row, which opens the League view on Boards. */
  settingsCard: 'League',
  settingsNone: 'Start or join a league',
  settingsNoneNote: 'Play other groups as a team.',
  settingsOpen: 'Opens the league on Boards',
});

/** "Count me in" (US-408): off until the person chooses, for this group. */
export const COUNT_COPY = Object.freeze({
  askTitle: (league: string) => `Your group is in the league ${league}`,
  askBody:
    'Count yourself in and your week score counts in the team’s average, which the other groups see. They never see your name or your figures.',
  countMeIn: 'Count me in',
  notMe: 'Not me',
  title: 'Count me in the league',
  detail:
    'Your week score counts in the team’s average. The other groups never see your name or your figures.',
  forGroup: (name: string) => `For ${name}`,
  /** Beside who sees it: "The team’s average: Every group in the league sees this". */
  average: 'The team’s average',
  on: 'You’re counted in.',
  off: 'You’re not counted any more.',
  couldNotStop: 'That didn’t go through. You’re still counted. Try again when you’re online.',
  steppedBack: 'You’ve stepped back, so your score isn’t in it for now.',
  notSharing: 'Your score isn’t in it while Check-ins or Dry days is off in What the group sees.',
});

/** Words for each refusal, by the server's code (docs/api.md, Leagues). */
export const LEAGUE_REFUSALS = Object.freeze({
  inLeague: 'Your group is already in a league. Leave it first, or wait until it ends.',
  notFound: 'That code doesn’t open a league. Check it, or ask for a fresh one.',
  full: 'That league is full: it holds up to 8 groups.',
  started: 'That league’s first week is over, so nobody new can join it.',
  limit: 'Too many tries. Wait a while, then try again.',
  ownerOnly: 'Only your group’s owner can do that.',
  notYours: 'Only the owner of the group that runs this league can take a team out.',
  teamGone: 'That team isn’t in the league any more.',
  noLeague: 'Your group isn’t in a league any more.',
  noGroup: 'You’re not in this group any more.',
});

/** The league's lines on the timeline (US-408, US-409). */
export const LEAGUE_LINE_COPY = Object.freeze({
  joined: (team: string, league: string) => `${team} joined the league ${league}.`,
  crownOne: (team: string, date: string) =>
    `${team} took the league crown for the week of ${date}.`,
  crownShared: (teams: string, date: string) =>
    `${teams} share the league crown for the week of ${date}.`,
});
