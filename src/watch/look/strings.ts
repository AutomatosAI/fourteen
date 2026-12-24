// Every word on the watch and its face (PRD-009 US-907 to US-910), for scripts/generate-watch-theme.ts to
// write for Swift. Where the phone already says a thing, this is the phone's own sentence. No sentence is
// typed into the watch's Swift (watch standard W9.4). When each of the link's is said is
// targets/watch/Link/LinkWords.swift's; when, by the contract, docs/watch-link.md's.

import { APP_NAME } from '../../brand/strings';
import { WATCH_WORKOUT_COPY } from '../../health/strings';
import { PINT_COPY } from '../../pint/strings';
import { PROGRAMME_COPY } from '../../programmes/strings';
import { DRY_COPY } from '../../today/strings';
import { MARK_COPY } from '../../together/strings';
import { WIDGET_COPY } from '../../widgets/strings';
import { PLAYER_COPY } from '../../workouts/strings';
import { counted, countedBy, line, loud, loudIn } from './line';

/** A number still to be filled in, for a function of the phone's that takes one. */
const number = (filled: string) => filled as unknown as number;

const OPEN_IPHONE = `Open ${APP_NAME} ${loud('on your iPhone.')}`;
const NOTHING_SENT = loud('Nothing was sent.');
const NOTHING_CHANGED = loud('Nothing was changed.');
const PHONE_AWAY = 'Your iPhone isn’t near';
const UPDATE = `Update ${APP_NAME} on your watch and iPhone.`;

const TODAY = Object.freeze({
  openIPhone: OPEN_IPHONE,
  today: DRY_COPY.today,
  ofLamps: line({ lamps: 'count' }, ({ lamps }) => `of ${lamps}`),
  score: line({ score: 'count', lamps: 'count' }, (at) => `${loud(at.score)} of ${at.lamps}`),
  scoreSaid: line(
    { score: 'count', lamps: 'count' },
    (at) => `${at.score} of ${at.lamps} this week.`,
  ),
  noWeek: WIDGET_COPY.noWeek,
  trained: counted(`${loud('1')} has trained today`, `${loud('{}')} have trained today`),
  trainedNone: 'Nobody has trained yet today',
  dryAsk: DRY_COPY.askToday,
  yes: DRY_COPY.yes,
  no: 'No',
  slip: loudIn(DRY_COPY.slipBack, 'Back on it tomorrow.'),
});

const PINT = Object.freeze({
  pintButton: PINT_COPY.button,
  pintAsk: line({ group: 'text' }, ({ group }) => `Tell ${group} you’re thinking about a pint?`),
  pintTell: 'Tell them',
  notNow: 'Not now',
  pintAsking: 'Asking your iPhone…',
  pintSent: `Sent ${loud('to your group.')}`,
  pintAway: `${PHONE_AWAY}. ${NOTHING_SENT}`,
  pintSilent: `No answer yet. ${loud('Look on your iPhone to see if it was sent.')}`,
  pintSignedOut: `${NOTHING_SENT} Open ${APP_NAME} on your iPhone.`,
  pintNoSignal: `Your iPhone has no signal. ${NOTHING_SENT}`,
  pintBusy: `Auto is still answering. ${NOTHING_SENT} Try in a moment.`,
  pintLate: `That took too long. ${NOTHING_SENT}`,
  pintUnread: `${NOTHING_SENT} ${UPDATE}`,
  pintRefused: NOTHING_SENT,
});

/** After Done, Skip, Pause, Carry on or Finish, asked of the iPhone and not done. */
const ASKED = Object.freeze({
  stillTrying: 'Still trying.',
  askedAway: `${PHONE_AWAY}. ${NOTHING_CHANGED}`,
  askedSilent: `No answer yet. ${loud('Look on your iPhone.')}`,
  askedNotHere: `Your iPhone ${loud('no longer has this workout.')}`,
  askedSignedOut: `${NOTHING_CHANGED} Open ${APP_NAME} on your iPhone.`,
  askedLate: `That took too long. ${NOTHING_CHANGED}`,
  askedUnread: `${NOTHING_CHANGED} ${UPDATE}`,
  askedRefused: NOTHING_CHANGED,
  gaveWay: `You started a later workout on your iPhone. ${loud('That one carries on.')}`,
});

const WORKOUTS = Object.freeze({
  workout: 'Workout',
  nextSession: PROGRAMME_COPY.nextSession,
  lastDone: 'Last one you did',
  minutesShort: counted('1 min', '{} min'),
  writtenByAI: 'Written by AI',
  noWorkouts: `No workouts here yet. ${loud(`Open ${APP_NAME} on your iPhone.`)}`,
  notHere: `This watch ${loud('no longer has that workout.')}`,
  anotherRunning: `${loud('Another workout is running.')} Starting this ends it.`,
  start: 'Start',
});

const PLAYER = Object.freeze({
  rest: PLAYER_COPY.rest,
  done: PLAYER_COPY.done,
  skip: PLAYER_COPY.skip,
  pause: PLAYER_COPY.pause,
  carryOn: PLAYER_COPY.resume,
  paused: PLAYER_COPY.paused,
  last: PLAYER_COPY.last,
  thenRest: 'Then: rest',
  then: line({ move: 'text' }, ({ move }) => `Then: ${move}`),
  next: line({ move: 'text' }, ({ move }) => `Next: ${loud(move)}`),
  nextTitle: 'Next',
  round: line({ round: 'count', rounds: 'count' }, (at) =>
    PLAYER_COPY.round(number(at.round), number(at.rounds)),
  ),
  reps: countedBy((count) => `${count} ${PLAYER_COPY.reps(count)}`),
  seconds: counted('1 second', '{} seconds'),
  minutes: counted('1 minute', '{} minutes'),
  timeLeft: line({ time: 'text' }, ({ time }) => `${time} left`),
  finish: PLAYER_COPY.finishConfirm,
  finishAsk: PLAYER_COPY.finishTitle,
  keepGoing: PLAYER_COPY.finishCancel,
  phoneAway: PHONE_AWAY,
  carryOnHere: 'Carry on here',
  heartSaid: countedBy(WATCH_WORKOUT_COPY.heartSaid),
});

const OTHERS = Object.freeze({
  others: 'The others',
  steps: line({ step: 'count', steps: 'count' }, (at) =>
    MARK_COPY.steps(number(loud(at.step)), number(at.steps)),
  ),
  finished: 'Finished',
  stopped: MARK_COPY.stopped,
  notStarted: 'Not started',
  alone: 'Nobody else is in yet.',
  lastKnown: MARK_COPY.saidStale,
});

/** At the end, and what Apple Health and its session have to do with it. */
const FINISH = Object.freeze({
  took: counted('1 minute.', '{} minutes.'),
  todaysSession: 'That’s today’s session.',
  saving: WATCH_WORKOUT_COPY.saving,
  notSaved: WATCH_WORKOUT_COPY.notSaved,
  short: counted(
    `${loud('1 minute.')} Under 20 doesn’t count for the week.`,
    `${loud('{} minutes.')} Under 20 doesn’t count for the week.`,
  ),
  thrownAway: loudIn(WATCH_WORKOUT_COPY.thrownAway, 'it wasn’t kept.'),
  healthTitle: WATCH_WORKOUT_COPY.askTitle,
  healthSaves: WATCH_WORKOUT_COPY.askSaves,
  healthHeart: WATCH_WORKOUT_COPY.askHeart,
  healthOnlyOne: WATCH_WORKOUT_COPY.onlyOne,
  healthNext: WATCH_WORKOUT_COPY.askNext,
  healthContinue: WATCH_WORKOUT_COPY.askContinue,
  healthRefused: loudIn(WATCH_WORKOUT_COPY.refused, 'No heart rate, and not saved.'),
  tookOver: loudIn(WATCH_WORKOUT_COPY.tookOver, 'This one goes on, with no heart rate.'),
  noSession: loudIn(WATCH_WORKOUT_COPY.noSession, 'No heart rate this time.'),
});

const GROUP = Object.freeze({
  /** In place of the group's name with the wrist down. */
  group: 'Group',
  you: 'You',
  noTable: 'No scores yet this week.',
  placeSaid: line(
    { place: 'count', initial: 'text', score: 'count' },
    (at) => `${at.place}, ${at.initial}, ${at.score}`,
  ),
  crownSaid: 'has the crown',
});

export const WATCH_WORDS = Object.freeze({
  ...TODAY,
  ...PINT,
  ...ASKED,
  ...WORKOUTS,
  ...PLAYER,
  ...OTHERS,
  ...FINISH,
  ...GROUP,
});

/** The watch face's, and nothing of the app's with them (US-910): no name, no question, no streak. */
export const FACE_WORDS = Object.freeze({
  weekName: WIDGET_COPY.weekName,
  weekDescription: 'Your week’s score, with a lamp for each.',
  startName: 'Start a workout',
  startDescription: 'Opens your workouts.',
  ofLamps: TODAY.ofLamps,
  scoreSaid: TODAY.scoreSaid,
  openApp: WIDGET_COPY.openApp,
});
