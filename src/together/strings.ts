// Training together's words (PRD-009 US-903).

/** The chat's line at a room's end: the workout named, or not when its title is held back. */
export const TOGETHER_LINE_COPY = Object.freeze({
  trained: (names: string, title: string) => `${names} trained together: ${title}.`,
  trainedOnly: (names: string) => `${names} trained together.`,
});

/** The line before joining, the same for a person who keeps check-ins private. */
export const JOIN_LINE = 'The others see which move you’re on and when you finish.';

/** Under Start on a workout's page. */
export const TOGETHER_START_COPY = Object.freeze({
  open: (group: string) => `Train together · ${group}`,
  /** Where the key has no room for the name, which goes under it. */
  openShort: 'Train together',
  withGroup: (group: string) => `With ${group}`,
  openSaid: (group: string, workout: string) => `Train together with ${group}: ${workout}`,
  change: 'Change group',
  changeSaid: (group: string) => `Change group, now ${group}`,
  groupsTitle: 'Train together with',
});

/** The sheet that asks for the wording 2027-06, round its lines. */
export const TOGETHER_WORDING_COPY = Object.freeze({
  title: 'Before you train together',
  intro: 'Your group sees something new, so we added these lines to what you agreed to:',
  agree: 'Agree and carry on',
  notNow: 'Not now',
});

export const ROOM_COPY = Object.freeze({
  title: 'Train together',
  loading: 'Opening the room…',
  none: 'That room isn’t there for you any more.',
  back: 'Back',
  whoIsIn: 'Who’s in',
  you: 'You',
  someone: 'Someone',
  join: 'Join',
  joinNewer: 'Join the new room',
  newer: 'Someone has opened another room.',
  startAll: 'Start for everyone',
  waitingFor: (name: string) => `Waiting for ${name} to start it.`,
  waitingForSomeone: 'Waiting for someone to start it.',
  waitingYou: 'Start it when everyone is in. A room nobody starts closes after 15 minutes.',
  startsIn: (seconds: number) => `Starting in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}`,
  secondsWord: (seconds: number) => (seconds === 1 ? 'second' : 'seconds'),
  countingDown: 'Starting in a few seconds.',
  begun: 'It has started.',
  over: 'This one is over.',
  tooLate: 'It started more than ten minutes ago, so you can’t join this one.',
  carryOn: 'Go to the workout',
  beginNow: 'Start now',
  putAway: 'You put this workout away.',
  finishedIt: 'You’ve finished this one.',
  stoppedIt: 'You stopped this one early.',
  leave: 'Leave the room',
  report: 'Report this',
  held: 'This workout can’t be shown.',
  noSignal: 'No signal. Your workout carries on.',
  lastRead: 'No signal. This is the room as it was last read.',
  cameIn: (names: string) => `In the room: ${names}`,
});

/** The server's refusals, in words (docs/api.md, "Train together"). */
export const ROOM_REFUSALS: Readonly<Record<string, string>> = Object.freeze({
  too_late: 'It started more than ten minutes ago, so you can’t join this one.',
  already_open: 'You’re already in a room. Leave that one first.',
  not_found: 'That room isn’t there for you any more.',
  item_not_found: 'That workout isn’t there any more.',
  no_group: 'You’re not in a group any more.',
  not_yours: 'Only the person who opened it can start it.',
  not_ready: 'Training together isn’t ready yet. Try again later.',
});

/** Each person's mark: on the player's line, the room and the finish. */
export const MARK_COPY = Object.freeze({
  steps: (step: number, steps: number) => `${step} of ${steps}`,
  done: 'Done',
  stopped: 'Stopped',
  notStarted: 'In',
  minutes: (minutes: number) => `${minutes} min`,
  said: (name: string, state: string) => `${name}, ${state}`,
  saidMove: (step: number, steps: number) => `move ${step} of ${steps}`,
  saidPaused: (step: number, steps: number) => `paused on move ${step} of ${steps}`,
  saidDone: 'finished',
  saidStopped: 'stopped early',
  saidWaiting: 'in, not started',
  saidStale: 'last known',
  minutesSaid: (minutes: number) => `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`,
  lineHint: 'Opens the room',
  finished: (names: string, count: number) => `${names} ${count === 1 ? 'has' : 'have'} finished`,
});

export const FINISHED_COPY = Object.freeze({
  title: 'Who did it',
  stillGoing: 'Still going',
  nobody: 'Nobody has finished yet.',
});

/** Today's card. */
export const TODAY_ROOM_COPY = Object.freeze({
  title: 'Training together',
  waiting: (name: string, workout: string) => `${name} is about to start ${workout}. Join in?`,
  going: (name: string, workout: string) => `${name} has started ${workout}. Join in?`,
  yours: (workout: string) => `Your room for ${workout} is open.`,
  inIt: (workout: string) => `You’re in the room for ${workout}.`,
  waitingSomeone: (workout: string) => `${workout} is about to start. Join in?`,
  goingSomeone: (workout: string) => `${workout} has started. Join in?`,
  aWorkout: 'a workout',
  open: 'Open the room',
});
