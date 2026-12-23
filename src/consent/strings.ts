// The consent step's wording (US-102; frame C-04 What goes where; PRD-001 6.12): what leaves the
// phone, where it goes and what stays, in plain words, and the AI companies the agents run on. The
// wording carries a version, CONSENT_VERSION, which POST /v1/consent records: a change to any word
// here, or to the list of AI companies, is a new wording and needs a new version (the test in
// __tests__/wording.test.ts fails until both move together, and the server's current version moves
// with them). Each later version only adds lines to the one before: "2027-02" the photo lines
// (US-209), "2027-03" the health lines (PRD-003 section 8: the weight percent, the week's averages,
// Physio and Sleep), and it says "in kilos" of the weight that stays on the phone, since a percent
// may now be shared. On Android one line of a version differs, the week's averages, which are not
// offered there (HEALTH_CONNECT_LINE); each phone's words have their own recorded digest.

import aiCompaniesList from './ai-companies.json';
import { deviceWord } from '../layout/device';

/** The wording's version, as the server knows it (docs/api.md: "2027-03", which added health). */
export const CONSENT_VERSION = '2027-03';

/**
 * The wording that names steps and distance shared with a group ("2027-04"): "2027-03" with the
 * activity lines. What the steps and distance switches agree to (src/activity-share). It is not the
 * first run's wording until the server names it as current (wordingVersion): an app before it would
 * stop new people while the server asked for a wording it does not hold.
 */
export const ACTIVITY_VERSION = '2027-04';

/**
 * The wording that names the week ahead ("2027-05", PRD-004 section 9): "2027-04" with the lines on
 * the week plan, big nights, dinners, programmes, leagues, the goal's figure, "training now" and the
 * weekly marks. A new person agrees to it at the start (firstRunVersion); a person already in is shown
 * its lines once, on Today, and again at the first switch that needs it.
 */
export const MORE_VERSION = '2027-05';

/**
 * The wording that names what people do together ("2027-06", PRD-009 section 9): "2027-05" with the
 * lines on a room trained in together and a group's dinners. A new person agrees to it at the start; a
 * person already in is asked at the first use (403 shared_consent_required), never on Today.
 */
export const SHARED_VERSION = '2027-06';

/** The wording that added photos: what the photo step agrees to (the server still takes it). */
export const PHOTOS_VERSION = '2027-02';

/** The wording before photos: a person who agreed to it is asked only for the photo lines. */
export const BEFORE_PHOTOS_VERSION = '2027-01';

/**
 * The AI companies whose models Auto, Trainer and Chef run on, in the order the wording names
 * them. The models are set by the owner on Automatos and are not known in this repository, so the
 * list is filled by hand (src/consent/ai-companies.json). Empty, the wording still reads correctly
 * and names none; scripts/check-release-env.js refuses a production or TestFlight build while it
 * is empty (TEMPLATE.md, owed).
 */
export const AI_COMPANIES: readonly string[] = Object.freeze(
  (aiCompaniesList as readonly unknown[]).filter(
    (name): name is string => typeof name === 'string' && name.trim() !== '',
  ),
);

/** One section of the wording: a heading and its lines. */
export type ConsentSection = Readonly<{ heading: string; lines: readonly string[] }>;

/** The words that never change with the list of companies. */
export const CONSENT_COPY = Object.freeze({
  title: 'What goes where',
  groupSees: Object.freeze({
    heading: 'Your group sees',
    lines: Object.freeze([
      'Check-ins, dry days, sessions and your week score',
      'What you post in Group',
    ]),
  }),
  serversKeep: Object.freeze({
    heading: 'Our servers keep',
    lines: Object.freeze([
      'Your email, your group and those numbers, so the table is the same on every phone',
      'Sign-in is handled by Clerk, with your email',
      `Your ${deviceWord()}’s notification address, when you allow notifications: it goes to us and to Expo, then to Apple or Google, to deliver them`,
      'A report you make. A report on a coach’s private reply also goes to Automatos AI',
    ]),
  }),
  coachesHeading: 'The coaches read',
  /** The coaches' first line: who runs them, then (when the list is not empty) on whose models. */
  coachesRunBy: 'Auto, Trainer and Chef are AI, run by Automatos AI',
  coachesRead: 'They read what you say to them and your numbers, to answer you.',
  messagesLine: 'Messages you send in Group and to a coach go through Automatos AI.',
  staysHeading: `Stays on this ${deviceWord()}`,
  /** "Full detail in the", the link, "." — drawn only when the build has the policy's address. */
  detailBefore: 'Full detail in the',
  privacyPolicy: 'Privacy policy',
  detailAfter: '.',
  agree: 'Agree and continue',
  notNow: 'Not now',
});

/** What stays on the phone, as the wordings before "2027-03" said it. */
export const STAYS_BEFORE_HEALTH: readonly string[] = Object.freeze([
  'Your raw workouts from Health',
  'Your weight',
]);

/** The same since "2027-03": a percent can be shared, so the weight that stays is the kilos. */
export const STAYS_SINCE_HEALTH: readonly string[] = Object.freeze([
  'Your raw workouts from Health',
  'Your weight in kilos',
]);

/** What "2027-02" added to "2027-01", section by section: the photo lines (US-209). */
export type AddedLines = Readonly<{
  groupSees: readonly string[];
  serversKeep: readonly string[];
  coachesRead: readonly string[];
  /** What it names as staying on the phone (since "2027-05"); absent = nothing new. */
  stays?: readonly string[];
}>;

export const PHOTO_LINES: AddedLines = Object.freeze({
  groupSees: Object.freeze(['Photos you add to Group or to a check-in']),
  serversKeep: Object.freeze([
    'Your photos, privately, for 90 days at most: only your group sees them, and you can delete one at any time',
  ]),
  coachesRead: Object.freeze([
    "A photo you send a coach (a food photo for Chef, or one with a group post that asks a coach) goes to Automatos AI with that one message, and isn't kept there",
  ]),
});

/** The line on the week's averages: an iPhone's, where they are read from Apple Health. */
export const WEEK_AVERAGES_LINE =
  'Your week’s averages from Health (sessions, sleep, resting heart rate and steps) go with each message to Auto, Trainer, Physio or Sleep, if you let coaches see your week. They are used for that one reply and not kept, but a reply may mention them';

/**
 * What the same place says on Android, in every version from "2027-03" (wording.ts forStore): the
 * week is not offered there, and nothing read from Health Connect goes to a coach.
 */
export const HEALTH_CONNECT_LINE =
  'Nothing Fourteen reads from Health Connect goes to a coach. A check-in you type in by hand does';

/**
 * What "2027-03" added to "2027-02" (PRD-003 section 8): the group sees a weight percent if the
 * person shares one; a coach can be sent the week's averages if they let it; Physio and Sleep are
 * AI too, run the same way. Both switches stay off until the person turns them on.
 */
export const HEALTH_LINES: AddedLines = Object.freeze({
  groupSees: Object.freeze([
    'The change in your weight since the season began, as a percent, if you share it. Never your weight itself, and we keep only the figures the board shows, while you share it',
  ]),
  serversKeep: Object.freeze([]),
  coachesRead: Object.freeze([
    'Physio and Sleep are AI too, run by Automatos AI in the same way',
    WEEK_AVERAGES_LINE,
  ]),
});

/**
 * What "2027-04" added to "2027-03": the group sees a week's steps and the kilometres of a week's
 * sessions, each only if the person shares it with that group, and the server keeps those weekly
 * totals while they do. Never a single reading, never sleep, heart rate or weight; not the coaches.
 */
export const ACTIVITY_LINES: AddedLines = Object.freeze({
  groupSees: Object.freeze([
    'Your week’s steps, and the kilometres of your week’s sessions, if you share them: each on its own switch, with the group you choose. Never a single reading, and never your sleep, heart rate or weight',
  ]),
  serversKeep: Object.freeze([
    'Those weekly totals, while you share them. Turning a switch off, leaving the group or deleting your data removes them',
  ]),
  coachesRead: Object.freeze([]),
});

/**
 * What "2027-05" added to "2027-04" (PRD-004 section 9). Every switch named here stays off until the
 * person turns it on, but the weekly marks, which stop in Settings.
 */
export const MORE_LINES: AddedLines = Object.freeze({
  groupSees: Object.freeze([
    'The days you plan to train in a week, and a big night you choose to tell them about',
    'That you started a workout, if you switch that on',
    'The total kept towards your group’s goal and how many add to it, if you add your money kept. If only you add to it, the total is your figure',
    'If your group is in a league and you say “Count me in”, your score counts in the team’s average, which the other groups see. They never see your name or your figures',
  ]),
  serversKeep: Object.freeze([
    'The days you plan to train, for a few days after each. A big night you tell a group about, for two days after it. Chef’s dinners for your week, for two weeks after it. Your programmes, until you delete them',
    'If you add your money kept to a group’s goal: that one figure, while you add it. Never what you drink or what it costs',
    'Each week, whether you opened Fourteen, checked in by hand, answered the dry question and talked to a coach. After the week we keep only totals with no names. You can stop it in Settings',
  ]),
  coachesRead: Object.freeze([
    'The days your group can see you plan to train, and a big night you tell them about, by the day’s name: in Auto’s Sunday round-up, and when someone asks a coach in Group. They go through Automatos AI. Never your goal’s figure, and never a big night you keep to yourself',
  ]),
  stays: Object.freeze([
    'A big night you keep to yourself',
    'Your shopping list’s ticks',
    'How far you have stepped up a programme, and whether you did every rep',
  ]),
});

/**
 * What "2027-06" added to "2027-05" (PRD-009 section 9). The ticks on a person's own list still stay
 * on the phone, as "2027-05" says; the ones on a group's list are the group's, and the words say which.
 */
export const SHARED_LINES: AddedLines = Object.freeze({
  groupSees: Object.freeze([
    'If you train together: that you joined, the move you’re on and when you finish',
    'If you share your dinners: the dinners, the shopping list, what you ticked and what you added',
  ]),
  serversKeep: Object.freeze([
    `A room you trained in, for a day. A group’s dinners, with what was ticked and added, for two weeks after their week. The ticks on a list you keep to yourself stay on this ${deviceWord()}`,
  ]),
  coachesRead: Object.freeze([]),
});

/** Nothing added: the wording as "2027-01" had it. */
export const NOTHING_ADDED: AddedLines = Object.freeze({
  groupSees: Object.freeze([]),
  serversKeep: Object.freeze([]),
  coachesRead: Object.freeze([]),
});

/** Words for what happens after Agree (POST /v1/consent; docs/api.md). */
export const CONSENT_NOTES = Object.freeze({
  /** 409 consent_version_stale with this wording still the server's: it changed while reading. */
  changed: 'The wording was just updated. Read it again, then agree.',
  /** The server's current wording is not this app's: the app must be updated first. */
  appBehind: 'This wording has changed since this version of Fourteen. Update the app to carry on.',
  /** 502 automatos_unavailable: the server kept the answer; the same call finishes it. */
  notFinished: 'We kept your answer but couldn’t finish recording it. Try again.',
  tryAgain: 'Try again',
  agreeing: 'Recording your answer…',
});

/**
 * The short ask before either health switch goes on (PRD-003 section 8): only the lines the person
 * has not agreed to yet, then Agree, which records "2027-03" and turns on only the switch touched.
 */
export const HEALTH_CONSENT_COPY = Object.freeze({
  title: 'Before this goes on',
  intro: 'This sends something new, so we added these lines to what you agreed to:',
  agree: 'Agree and turn it on',
  notNow: 'Not now',
  notNowNote: 'Nothing changed. It stays off.',
});

/** The words round the lines a person has not agreed to yet (HealthConsentStep `words`). */
export type AddedLinesCopy = Readonly<Record<'title' | 'intro' | 'agree' | 'notNow', string>>;

/**
 * The same lines on Today, once, for a person already in (PRD-004 section 9): agreeing there turns
 * no switch on, but the weekly count starts with it, and the words say both.
 */
export const MORE_CARD_COPY: AddedLinesCopy = Object.freeze({
  title: 'New in what you agree to',
  intro:
    'We added these lines for what’s new in Fourteen. Agreeing turns no switch on. The weekly count starts when you agree, and stops in Settings whenever you like.',
  agree: 'Agree',
  notNow: 'Not now',
});
