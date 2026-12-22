// The cases the watch's own player is held to (watch standard W9.3, PRD-009 US-908): what the phone's
// player (src/workouts/player.ts, the truth) answers for each state and action, written to player.json
// and read by targets/watch/Core/Tests. Nothing here is worked out by hand: every result comes from the
// real reducer, so a change to it changes the file, __tests__/player-cases.test.ts fails until it is
// written again (`npx tsx src/watch/cases/write.ts`), and then the watch's tests fail until its Swift
// says the same. A state is the whole player with its workout named, not repeated.

import { MINUTES_FEWEST, MINUTES_MOST } from '../../today/check-in';
import { finishOffer } from '../../workouts/finish';
import { AWAY_MOST_MS, minutesTaken, startPlayer } from '../../workouts/player';
import { moveCount, stepsOf, type Step } from '../../workouts/steps';
import { actionCases } from './action-cases';
import { dayCases, staleCases } from './day-cases';
import { after, at, begin, HOUR, MIN, S, stateOf, T0 } from './play';
import { CASE_WORKOUTS, type CaseWorkout } from './workouts';

const ENDS = [
  ['a second', S, 0],
  ['a moment under a minute', MIN - 1, 0],
  ['a minute', MIN, 0],
  ['a moment under two', 2 * MIN - 1, 0],
  ['a moment under twenty minutes', 20 * MIN - 1, 0],
  ['twenty minutes', 20 * MIN, 0],
  ['twenty-five, eight of them paused', 25 * MIN, 8 * MIN],
  ['ninety seconds, forty of them paused', 90 * S, 40 * S],
  ['longer than a check-in takes', 11 * HOUR, 0],
] as const;

/** How long it took, and whether the finish offers a check-in or says it was short. */
function ends() {
  return ENDS.map(([name, long, paused]) => {
    const from = begin('mixed');
    const now = at(0) + long;
    const played = after(
      from,
      { type: 'pause', now: T0 + S },
      { type: 'resume', now: T0 + S + paused },
      { type: 'finish', now },
    );
    const { kind, minutes } = finishOffer(played.player);
    return {
      name,
      state: stateOf(played),
      minutes: minutesTaken(played.player),
      offer: kind,
      said: minutes,
    };
  });
}

function starts() {
  const programme = { id: 'b-1', session: 3, weeks: 6 };
  const from = [
    ...(Object.keys(CASE_WORKOUTS) as CaseWorkout[]).map((workout) => begin(workout)),
    begin('mixed', T0, programme),
  ];
  const nobodysOwn = startPlayer({
    itemId: null,
    type: 'run',
    workout: CASE_WORKOUTS.timed,
    now: T0,
  });
  return [...from, { workout: 'timed', player: nobodysOwn } as const].map((each) => ({
    name: `${each.workout}, ${each.player.programme === null ? each.player.type : 'a session'}`,
    now: T0,
    state: stateOf(each),
  }));
}

const stepLine = (step: Step) =>
  step.kind === 'rest'
    ? { rest: step.seconds }
    : {
        move: step.move.name,
        part: step.part,
        round: step.round,
        rounds: step.rounds,
        number: step.number,
        seconds: step.move.seconds,
      };

/** Each workout as it is walked: every step of a short one, the count of a long one. */
function walks() {
  return (Object.keys(CASE_WORKOUTS) as CaseWorkout[]).map((workout) => {
    const steps = stepsOf(CASE_WORKOUTS[workout]);
    const isLong = workout.startsWith('longest');
    return {
      workout,
      moves: moveCount(CASE_WORKOUTS[workout]),
      count: steps.length,
      steps: isLong ? null : steps.map(stepLine),
    };
  });
}

export function playerCases() {
  return {
    figures: {
      awayMostMs: AWAY_MOST_MS,
      minutesFewest: MINUTES_FEWEST,
      minutesMost: MINUTES_MOST,
    },
    workouts: CASE_WORKOUTS,
    walks: walks(),
    starts: starts(),
    actions: actionCases(),
    ends: ends(),
    stale: staleCases(),
    days: dayCases(),
  };
}

const isList = (value: unknown): value is readonly unknown[] => Array.isArray(value);
const oneALine = (values: readonly unknown[]) =>
  `[\n${values.map((each) => `    ${JSON.stringify(each)}`).join(',\n')}\n  ]`;

/** The file: one case a line, so a change to the player reads as the cases it changed. */
export function playerCasesText(): string {
  const about =
    'Written by src/watch/cases/write.ts from src/workouts/player.ts: never by hand. Made up.';
  const entries = Object.entries({ about, ...playerCases() }).map(
    ([key, value]) => `  "${key}": ${isList(value) ? oneALine(value) : JSON.stringify(value)}`,
  );
  return `{\n${entries.join(',\n')}\n}\n`;
}
