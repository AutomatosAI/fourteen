// User-facing copy for the workout player and its finish (PRD-002 US-204). No designer frames
// exist: the words follow the app's. Nothing here talks of calories, weight or bodies (R9).

export const PLAYER_COPY = Object.freeze({
  stop: 'Stop if anything hurts.',
  position: (number: number, total: number) => `Move ${number} of ${total}`,
  round: (round: number, rounds: number) => `Round ${round} of ${rounds}`,
  rest: 'Rest',
  reps: (count: number) => (count === 1 ? 'rep' : 'reps'),
  repsLabel: (count: number, name: string) => `${name}: ${count} ${count === 1 ? 'rep' : 'reps'}`,
  secondsLeft: (count: number) => `${count} ${count === 1 ? 'second' : 'seconds'} left`,
  secondsWord: 'seconds',
  next: (name: string) => `Next: ${name}`,
  last: 'Last one',
  done: 'Done',
  skip: 'Skip',
  skipRest: 'Skip the rest',
  pause: 'Pause',
  resume: 'Carry on',
  paused: 'Paused',
  finish: 'Finish now',
  finishTitle: 'Finish this workout now?',
  finishBody: 'It ends here, with the minutes you’ve done.',
  finishConfirm: 'Finish',
  finishCancel: 'Keep going',
  close: 'Close',
  moveSaid: (name: string, amount: string) => `${name}, ${amount}`,
  restSaid: (seconds: number, next: string | null) =>
    next === null ? `Rest, ${seconds} seconds` : `Rest, ${seconds} seconds. Next: ${next}`,
  none: 'No workout is under way.',
  backToWorkouts: 'Back to Workouts',
});

export const CARRY_ON_COPY = Object.freeze({
  title: 'Workout under way',
  line: (title: string, number: number, total: number) => `${title} · move ${number} of ${total}`,
  finished: (title: string) => `${title} · finished`,
  open: 'Carry on',
  putAway: 'Put it away',
});

export const FINISH_COPY = Object.freeze({
  title: 'Done',
  took: (minutes: number) => `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`,
  minutesWord: (minutes: number) => (minutes === 1 ? 'minute' : 'minutes'),
  short:
    'Under 20 minutes doesn’t count for the week: a session counts from 20 minutes. Good work all the same.',
  checkInTitle: 'Check it in',
  type: 'Type',
  submit: (minutes: number) => `Check in ${minutes} min`,
  healthNote: 'If Health records this workout too, that one takes its place.',
  notNow: 'Not now',
  checkedIn: 'Checked in.',
});

/** Start with another workout under way (StartWorkout.tsx). */
export const START_COPY = Object.freeze({
  title: 'Another workout is under way',
  running: (title: string) => `“${title}” isn’t finished. Starting this one puts it away.`,
  finished: (title: string) =>
    `“${title}” is done but not checked in. Starting this one puts it away.`,
  start: 'Start this one',
  carryOn: 'Go back to it',
});
