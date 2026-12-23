// User-facing copy for Today (C-08, C-Android-08) and the check-in by hand (C-13), word for word as
// the frames have them where a frame draws it. These are the app's own words: no model writes any
// of them, so none carries the AI caption, and a number in them is always the server's (R6). After
// a slip the words are fixed and say nothing about failing (6.3, R9).

import { APP_NAME } from '../brand/strings';
import { deviceWord } from '../layout/device';

/** What Today, the boards and Me's month show before they have anything (rule 6.4). */
export const DAY_STATE_COPY = Object.freeze({
  loadingToday: 'Loading today…',
  loadingBoards: 'Loading the boards…',
  loadingMonth: 'Loading your month…',
  offlineTitle: `Can’t reach ${APP_NAME}`,
  offlineMessage: 'Nothing is lost. Try again when you have a signal.',
  noGroupTitle: 'You’re not in a group',
  noGroupMessage: 'Start one, or join a friend’s.',
});

/** Who sees a number (US-117). */
export const WHO_SEES_COPY = Object.freeze({
  group: 'The group sees this',
  you: 'Only you',
  /** A team's figures in a league (PRD-004 US-408). */
  league: 'Every group in the league sees this',
  /** The group's goal: the total, never a figure of one person's (PRD-004 US-410). */
  total: 'The group sees this in the total',
  /** A label for one figure of several on a card: "Dry: Only you". */
  of: (what: string, words: string) => `${what}: ${words}`,
});

const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

/** The dry question and its answers (C-08 evening, yesterday's question, answered, after a slip). */
export const DRY_COPY = Object.freeze({
  askToday: 'Dry today?',
  askTodayNote: 'Counts before midnight',
  askYesterday: 'Dry yesterday?',
  askYesterdayNote: 'Answer before noon to count yesterday.',
  yes: 'Yes',
  drink: 'I had a drink',
  answered: 'Dry today',
  countedAt: (time: string) => `Counted at ${time}.`,
  changeIt: 'Change it',
  /** "Thursday: you had a drink"; "Today: you had a drink". */
  slipTitle: (day: string) => `${day}: you had a drink`,
  today: 'Today',
  slipBack: 'Noted. Back on it tomorrow.',
  /** The season's dry days still standing after a slip: "Your 12 dry days this month still stand." */
  slipStands: (count: number, period: string) =>
    count === 1
      ? `Your 1 dry day ${period} still stands.`
      : `Your ${count} dry days ${period} still stand.`,
  thisMonth: 'this month',
  thisSeason: 'this season',
  /** The card under a slip (C-08 after a slip). */
  seasonDaysIn: (month: string) => `Dry days in ${month}`,
  seasonDaysThisSeason: 'Dry days this season',
  /** An answer given with no signal: kept on the phone and sent once, when Today next loads. */
  savedAt: (time: string) => `Saved at ${time}. It sends when you’re back online.`,
  /** An answer the server would not take, for a day that had closed. */
  closed: (day: string) => `Your answer for ${day} wasn’t counted: that day closed at noon.`,
  refused: (day: string) => `Your answer for ${day} wasn’t counted.`,
  notDoing: 'You’re not doing dry days this week, so that answer wasn’t counted.',
  notInSeason: 'That day isn’t in the season, so that answer wasn’t counted.',
  failed: 'Your answer wasn’t sent. Try again.',
});

/** The streak line at the foot of the week card: "Dry streak: 3 days". */
export const STREAK_COPY = Object.freeze({
  label: 'Dry streak:',
  running: days,
  waiting: 'counts once you answer yesterday',
  restarts: 'starts again tonight',
  starts: 'starts tonight',
});

/** The week card (C-08 Your week). */
export const WEEK_COPY = Object.freeze({
  title: 'Your week',
  score: 'Week score',
  outOf: (outOf: number) => `/ ${outOf}`,
  scoreLabel: (score: number, outOf: number) => `Week score ${score} of ${outOf}`,
  legendDry: 'Dry',
  legendDrink: 'Had a drink',
  legendToCome: 'To come',
  legendSession: 'Session',
  rowDry: 'Dry',
  rowSession: 'Gym',
  gridLabel: 'This week by day: dry days and session days',
  dayDry: Object.freeze({
    dry: 'dry',
    drink: 'had a drink',
    open: 'not answered yet',
    missed: 'no answer',
    to_come: 'to come',
    off: '',
  }),
  daySession: 'session',
  dayNone: 'not in your season',
  checkIn: 'Check in by hand',
  checkedIn: 'Checked in today',
  takeBack: 'Take it back',
  takenBack: 'Taken back.',
  takeBackFailed: 'That check-in wasn’t taken back. Try again.',
});

/** The group card (C-08 The group, new group). */
export const GROUP_TODAY_COPY = Object.freeze({
  title: 'The group',
  sessions: 'Sessions',
  dryDays: 'Dry days',
  barOf: (target: number) => `/ ${target}`,
  barLabel: (name: string, done: number, target: number) => `${name}: ${done} of ${target}`,
  trainedToday: 'Trained today',
  ofPeople: (people: number) => `of ${people}`,
  you: 'You',
  trained: (name: string) => `${name}: trained`,
  notYet: (name: string) => `${name}: not yet`,
  /** A friend who does not share check-ins: neither ticked nor dashed. */
  notSharing: 'Not sharing',
  notSharingLabel: (name: string) => `${name}: not sharing`,
  /** The person's own entry in the list, by who sees it. */
  yourTick: 'Your tick',
  legendTrained: 'Ticked: trained',
  legendNotYet: 'Dashed: not yet',
  justYou: 'Just you so far',
  startsWithFriend: 'Targets and the table start when a friend joins.',
  yourCode: (code: string) => `Your code is ${code}.`,
});

/** The season around Today: before it starts, and once it has ended. */
export const SEASON_TODAY_COPY = Object.freeze({
  before: (date: string) => `The season starts ${date}.`,
  beforeNote: 'Your targets, the dry question and the boards start then.',
  endedMonth: (month: string) => `${month}’s done`,
  endedSeason: 'The season’s done',
  endedNote: 'The final table is on Boards.',
  seeBoards: 'See the final table',
});

/** Today out of date (C-08 out of date). */
export const OUT_OF_DATE_COPY = Object.freeze({
  lastUpdated: (when: string) => `Last updated ${when}`,
  justNow: 'just now',
  minutesAgo: (count: number) => `${count} ${count === 1 ? 'minute' : 'minutes'} ago`,
  hoursAgo: (count: number) => `${count} ${count === 1 ? 'hour' : 'hours'} ago`,
  daysAgo: (count: number) => `${count} ${count === 1 ? 'day' : 'days'} ago`,
  holds: `Showing what this ${deviceWord()} holds. Answers send when you’re back online.`,
  dayGone: `Showing what this ${deviceWord()} holds from an earlier day. The dry question comes back once Today is up to date.`,
  tryAgain: 'Try again',
});

/** Check in by hand (C-13). The group sees the type, the minutes and the time, never a place. */
export const CHECK_IN_COPY = Object.freeze({
  title: 'Check in by hand',
  type: 'Type',
  types: Object.freeze({
    strength: 'Gym',
    run: 'Run',
    walk: 'Walk',
    cycle: 'Cycle',
    swim: 'Swim',
    hiit: 'HIIT',
    yoga: 'Yoga',
    sport: 'Sport',
    other: 'Other',
  }),
  howLong: 'How long',
  started: (day: string, time: string) => `${day}, ${time}`,
  today: 'Today',
  yesterday: 'Yesterday',
  earlier: 'Earlier start',
  later: 'Later start',
  shorter: 'Shorter',
  longer: 'Longer',
  minutes: (count: number) => `${count} min`,
  groupWillSee: 'The group will see this as self-reported.',
  preview: (name: string, type: string, minutes: number) =>
    `${name} checked in: ${type.toLowerCase()}, ${minutes} min. Self-reported.`,
  submit: 'Check in',
  checkedIn: 'Checked in.',
  already: 'That day already has a session, so this one wasn’t added.',
  notFinished: 'That session hasn’t finished yet.',
  dayClosed: 'That day has closed. A session counts until noon the next day.',
  notInSeason: 'That day isn’t in the season.',
});
