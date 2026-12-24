// Every action in every state the player can be in, and what the plan asks for by name: pauses of each
// length, five minutes away, a press twice, the last step, a finish early, one move, the longest there
// can be. Every result is the real reducer's (src/workouts/player.ts).

import { minutesTaken, secondsLeft, shareLeft, type PlayerAction } from '../../workouts/player';
import { stepsOf } from '../../workouts/steps';
import { after, at, begin, HOUR, MIN, S, stateOf, type CaseState, type Played } from './play';
import { CASE_WORKOUTS } from './workouts';

export type ActionCase = Readonly<{
  name: string;
  state: CaseState;
  action: PlayerAction;
  result: CaseState;
  /** What the screen reads of the result at the action's moment. */
  left: number | null;
  share: number | null;
  minutes: number;
}>;

type Told = readonly [label: string, action: PlayerAction];

function caseOf(name: string, from: Played, action: PlayerAction): ActionCase {
  const to = after(from, action);
  return {
    name,
    state: stateOf(from),
    action,
    result: stateOf(to),
    left: secondsLeft(to.player, action.now),
    share: shareLeft(to.player, action.now),
    minutes: minutesTaken(to.player),
  };
}

/** One case for each action, each from where the one before it ended. */
function played(name: string, from: Played, told: readonly Told[]): readonly ActionCase[] {
  return told.map(([label, action], at) =>
    caseOf(`${name}: ${label}`, after(from, ...told.slice(0, at).map(([, each]) => each)), action),
  );
}

const done = (seconds: number, step: number): PlayerAction => ({
  type: 'done',
  now: at(seconds),
  step,
});
const skip = (seconds: number, step: number): PlayerAction => ({
  type: 'skip',
  now: at(seconds),
  step,
});
const other = (type: 'pause' | 'resume' | 'tick' | 'finish', seconds: number): PlayerAction => ({
  type,
  now: at(seconds),
});

const waiting = begin('mixed');
const resting = after(waiting, done(60, 0));
const holding = after(resting, skip(62, 1));
const lastMove = after(holding, skip(64, 2), skip(65, 3));

/** Every state the player can be in, by what the wrist would show, all at 65 seconds or before. */
export const STATES: Readonly<Record<string, Played>> = {
  'waiting on a move in reps': waiting,
  'in a rest': resting,
  'in a timed move': holding,
  'on the last move': lastMove,
  'paused on a move in reps': after(waiting, other('pause', 63)),
  'paused in a rest': after(resting, other('pause', 63)),
  'paused in a timed move': after(holding, other('pause', 64)),
  finished: after(lastMove, done(66, 4)),
};

/** Every action there is: a new one does not compile until it is here. */
const TRIED = {
  done: (now, index) => [
    ['Done', { type: 'done', now, step: index }],
    ['Done drawn for the step before', { type: 'done', now, step: Math.max(0, index - 1) }],
    ['Done drawn for the step after', { type: 'done', now, step: index + 1 }],
  ],
  skip: (now, index) => [
    ['Skip', { type: 'skip', now, step: index }],
    ['Skip drawn for the step before', { type: 'skip', now, step: Math.max(0, index - 1) }],
  ],
  pause: (now) => [['Pause', { type: 'pause', now }]],
  resume: (now) => [['Resume', { type: 'resume', now }]],
  tick: (now) => [['a tick', { type: 'tick', now }]],
  finish: (now) => [['Finish', { type: 'finish', now }]],
} as const satisfies Record<PlayerAction['type'], (now: number, index: number) => readonly Told[]>;

/** Every action in every state, soon after and five minutes later. */
function everyAction(): readonly ActionCase[] {
  return Object.entries(STATES).flatMap(([state, from]) =>
    (
      [
        ['soon after', 70],
        ['five minutes later', 365],
      ] as const
    ).flatMap(([when, seconds]) =>
      Object.values(TRIED)
        .flatMap((tried): readonly Told[] => tried(at(seconds), from.player.index))
        .map(([label, action]) => caseOf(`${state}, ${when}: ${label}`, from, action)),
    ),
  );
}

const PAUSES = [
  ['no time at all', 0],
  ['a millisecond', 1],
  ['just under a second', S - 1],
  ['a second', S],
  ['longer than the rest has left', 29.5 * S],
  ['five minutes', 5 * MIN],
  ['two hours', 2 * HOUR],
  ['past midnight', 9 * HOUR],
  ['the clock put back meanwhile', -90 * S],
] as const;

function pauses(): readonly ActionCase[] {
  return PAUSES.flatMap(([long, ms]) => {
    const back = at(70) + ms;
    return played(`a pause of ${long}`, resting, [
      ['Pause', other('pause', 70)],
      ['a tick while paused', { type: 'tick', now: back }],
      ['Pause again', { type: 'pause', now: back }],
      ['Resume', { type: 'resume', now: back }],
      ['a tick a second later', { type: 'tick', now: back + S }],
      ['Done after it', { type: 'done', now: back + 2 * S, step: 1 }],
    ]);
  });
}

function awayAndTwice(): readonly ActionCase[] {
  const timed = begin('timed');
  return [
    ...played('five minutes away', resting, [
      ['through a rest and a timed move', other('tick', 360)],
      ['Done on the move it stopped at', done(361, 4)],
    ]),
    ...played('five minutes away, every step timed', timed, [
      ['a moment before the first ends', { type: 'tick', now: at(40) - 1 }],
      ['at the moment it ends', other('tick', 40)],
      ['through several', other('tick', 130)],
      ['to the end and long past it', other('tick', 430)],
    ]),
    ...played('Done pressed for a step that ran out', holding, [['nothing', done(300, 2)]]),
    ...played('Done pressed twice', waiting, [
      ['first', done(60, 0)],
      ['second', done(60.2, 0)],
    ]),
    ...played('Skip pressed twice', waiting, [
      ['first', skip(60, 0)],
      ['second', skip(60.2, 0)],
      ['on the rest, which is not a move', skip(61, 1)],
    ]),
    ...played('a clock put back', resting, [
      ['a tick', other('tick', 30)],
      ['Pause', other('pause', 30)],
      ['Resume', other('resume', 20)],
    ]),
  ];
}

function endings(): readonly ActionCase[] {
  const hold = begin('oneTimedMove');
  return [
    ...played('the last move', lastMove, [['Done', done(70, 4)]]),
    ...played('the last move skipped', lastMove, [['Skip', skip(70, 4)]]),
    ...played('finished early', holding, [
      ['Finish', other('finish', 80)],
      ['Done after it', done(81, 2)],
    ]),
    ...played('finished while paused', after(holding, other('pause', 70)), [
      ['Finish', other('finish', 100)],
    ]),
    ...played('one move', begin('oneMove'), [
      ['Done', done(90, 0)],
      ['Pause after the end', other('pause', 91)],
    ]),
    ...played('one timed move', hold, [
      ['still going', other('tick', 44)],
      ['ended by itself', other('tick', 200)],
    ]),
    ...played('Pause pressed after the last clock ran out', hold, [['Pause', other('pause', 60)]]),
    ...played('Skip on the only move', begin('oneMove'), [['Skip', skip(5, 0)]]),
  ];
}

/** Every step of a workout with parts and rounds, done one by one. */
function wholeWorkout(): readonly ActionCase[] {
  const from = begin('parts');
  const told = stepsOf(CASE_WORKOUTS.parts).map((_, step): Told => [
    `Done on step ${step}`,
    done(50 * (step + 1), step),
  ]);
  return played('from the first step to the last', from, told);
}

function theLongest(): readonly ActionCase[] {
  const steps = stepsOf(CASE_WORKOUTS.longest).length;
  const skips = Array.from({ length: steps - 1 }, (_, step) => skip(step + 1, step));
  const last = after(begin('longest'), ...skips);
  return [
    ...played('the longest workout', last, [['every move skipped', skip(steps, steps - 1)]]),
    ...played('the longest workout, every step timed', begin('longestTimed'), [
      ['nine days later', { type: 'tick', now: at(9 * 24 * 3600) }],
    ]),
  ];
}

export function actionCases(): readonly ActionCase[] {
  return [
    ...everyAction(),
    ...pauses(),
    ...awayAndTwice(),
    ...endings(),
    ...wholeWorkout(),
    ...theLongest(),
  ];
}
