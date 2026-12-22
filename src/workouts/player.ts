// The workout player's state (PRD-002 US-204), as a pure reducer over kept times, never counted
// ticks: a step's clock is the moment it began, so a locked phone, a closed app or a slow frame
// loses nothing. A move in reps waits for the person's tick; a rest and a timed move run on their
// own, and when one ends the next begins at the moment it ended (so five minutes locked in a rest
// carry on through any timed moves after it and stop at the next move in reps). Pause holds the
// clock: on resume it moves on by the time paused, which the minutes taken leave out. Skip ends a
// step at once, and Done or Skip carries the step it was drawn for, so a second quick tap that
// arrives after the player has moved on is ignored. Finish ends the workout early, or it ends with
// its last step. What is kept and for how long (isStale): a running workout left alone for
// AWAY_MOST_MS is put away; a paused one stays for the rest of its day; a finished one stays until
// it is checked in, put away by the person, or its day can no longer be checked in. A move skipped is
// remembered, and so is the programme's session it is (PRD-004 US-412), for what its end means
// (results.ts). The state is JSON, kept in the encrypted store between launches (kept.ts). Pure:
// every moment is handed in.

import { addDays } from '../lib/calendar';
import { localDateOf } from '../lib/local-day';

import { z } from 'zod';

import { WorkoutSchema, type Workout } from '../book/content';
import { CheckInTypeSchema, type CheckInType } from '../today/schemas';
import { clockSeconds, stepsOf, type Step } from './steps';

/** A workout untouched this long is put away: the longest is two hours, and a pause or two. */
export const AWAY_MOST_MS = 3 * 60 * 60 * 1000;
const MS = 1000;
const MINUTE_MS = 60 * MS;

const Moment = z.number().int().nonnegative();

/** The programme's session a workout is: which one, and how many weeks the programme has. */
export const ProgrammeSessionSchema = z.object({
  id: z.string().min(1).max(200),
  session: z.number().int().nonnegative(),
  weeks: z.number().int().positive(),
});
export type ProgrammeSession = z.infer<typeof ProgrammeSessionSchema>;

export const PlayerSchema = z.object({
  /** The book's id or the library's; null for a draft that was not saved. */
  itemId: z.string().min(1).max(200).nullable(),
  /** The check-in the finish offers first. */
  type: CheckInTypeSchema,
  workout: WorkoutSchema,
  startedAt: Moment,
  /** The last time the person did anything: for putting away a workout left alone. */
  touchedAt: Moment,
  /** The step now; finished once it has passed the last. */
  index: z.number().int().nonnegative(),
  /** When the step's clock began; null for a move in reps, which waits for the tick. */
  clock: Moment.nullable(),
  pausedAt: Moment.nullable(),
  /** Time paused so far, left out of the minutes taken. */
  pausedMs: Moment,
  finishedAt: Moment.nullable(),
  /** The moves skipped, by their step; a rest skipped is not one. */
  skipped: z.array(z.number().int().nonnegative()).default([]),
  /** Null for a workout that is no programme's (and for one kept before programmes). */
  programme: ProgrammeSessionSchema.nullable().default(null),
});
export type Player = z.infer<typeof PlayerSchema>;

/** Done and Skip name the step they were drawn for (`step`, the player's index then). */
export type PlayerAction =
  | Readonly<{ type: 'done'; now: number; step: number }>
  | Readonly<{ type: 'skip'; now: number; step: number }>
  | Readonly<{ type: 'pause'; now: number }>
  | Readonly<{ type: 'resume'; now: number }>
  | Readonly<{ type: 'tick'; now: number }>
  | Readonly<{ type: 'finish'; now: number }>;

export type StartInput = Readonly<{
  itemId: string | null;
  type: CheckInType;
  workout: Workout;
  now: number;
  /** The programme's session it is; left out for any other workout. */
  programme?: ProgrammeSession;
}>;

const clockFor = (step: Step | undefined, at: number) =>
  step !== undefined && clockSeconds(step) !== null ? at : null;

export function startPlayer(input: StartInput): Player {
  const first = stepsOf(input.workout)[0];
  return {
    itemId: input.itemId,
    type: input.type,
    workout: input.workout,
    startedAt: input.now,
    touchedAt: input.now,
    index: 0,
    clock: clockFor(first, input.now),
    pausedAt: null,
    pausedMs: 0,
    finishedAt: null,
    skipped: [],
    programme: input.programme ?? null,
  };
}

/** The step now; null once finished. */
export function currentStep(player: Player): Step | null {
  if (player.finishedAt !== null) return null;
  return stepsOf(player.workout)[player.index] ?? null;
}

/** The next step begins at `at`; past the last, the workout ends then. */
function advance(player: Player, at: number): Player {
  const steps = stepsOf(player.workout);
  const index = player.index + 1;
  if (index >= steps.length) return { ...player, index, clock: null, finishedAt: at };
  return { ...player, index, clock: clockFor(steps[index], at) };
}

/** When the running clock of the step now ends; null when none runs. */
export function clockEnds(player: Player): number | null {
  const step = currentStep(player);
  const seconds = step === null ? null : clockSeconds(step);
  return seconds === null || player.clock === null ? null : player.clock + seconds * MS;
}

/** Every clock that has run out by `now` ends, and the next begins where it ended. */
function settle(player: Player, now: number): Player {
  if (player.pausedAt !== null) return player;
  let settled = player;
  for (let end = clockEnds(settled); end !== null && end <= now; end = clockEnds(settled)) {
    settled = advance(settled, end);
  }
  return settled;
}

function resumed(player: Player, now: number): Player {
  if (player.pausedAt === null) return player;
  const held = Math.max(0, now - player.pausedAt);
  const clock = player.clock === null ? null : player.clock + held;
  return { ...player, clock, pausedAt: null, pausedMs: player.pausedMs + held };
}

const touched = (player: Player, now: number): Player => ({
  ...player,
  touchedAt: Math.max(player.touchedAt, now),
});

/** The move now counted as skipped; a rest is not a move. */
function withSkip(player: Player): Player {
  return currentStep(player)?.kind === 'move'
    ? { ...player, skipped: [...player.skipped, player.index] }
    : player;
}

/**
 * Done, Skip or Finish: the clock settled to now, then the step or the whole workout ends. Done or
 * Skip drawn for a step the player has since left (`step`) changes nothing.
 */
function ended(player: Player, now: number, step: number | null, skip = false): Player {
  const live = settle(resumed(player, now), now);
  if (live.finishedAt !== null) return live;
  if (step === null) return touched({ ...live, clock: null, finishedAt: now }, now);
  return live.index === step ? touched(advance(skip ? withSkip(live) : live, now), now) : player;
}

function paused(player: Player, now: number): Player {
  return player.pausedAt === null
    ? touched({ ...settle(player, now), pausedAt: now }, now)
    : player;
}

export function playerReducer(player: Player, action: PlayerAction): Player {
  if (player.finishedAt !== null) return player;
  const { now } = action;
  switch (action.type) {
    case 'tick':
      return settle(player, now);
    case 'pause':
      return paused(player, now);
    case 'resume':
      return touched(resumed(player, now), now);
    case 'done':
      return ended(player, now, action.step);
    case 'skip':
      return ended(player, now, action.step, true);
    case 'finish':
      return ended(player, now, null);
    default:
      return player;
  }
}

/** Seconds left on the clock now, rounded up; null for a move in reps or once finished. */
export function secondsLeft(player: Player, now: number): number | null {
  const end = clockEnds(player);
  if (end === null) return null;
  const at = player.pausedAt ?? now;
  return Math.max(0, Math.ceil((end - at) / MS));
}

/** How much of the running clock is left, 1 to 0; null for a move in reps or once finished. */
export function shareLeft(player: Player, now: number): number | null {
  const end = clockEnds(player);
  if (end === null || player.clock === null) return null;
  const whole = end - player.clock;
  const at = player.pausedAt ?? now;
  return whole <= 0 ? 0 : Math.min(Math.max((end - at) / whole, 0), 1);
}

/**
 * The whole minutes the workout really took, pauses left out, rounded down: the session it sends
 * (its start and these minutes) never ends later than the moment it finished, so never in the
 * server's future. At least one.
 */
export function minutesTaken(player: Player): number {
  const end = player.finishedAt ?? player.touchedAt;
  return Math.max(1, Math.floor((end - player.startedAt - player.pausedMs) / MINUTE_MS));
}

const dayOf = (moment: number) => localDateOf(new Date(moment));

/**
 * A workout no longer kept: a running one left alone for AWAY_MOST_MS; a paused one once its day is
 * over; a finished one once its day can no longer be checked in (a check-in is taken for today and
 * yesterday at most, docs/api.md `checkInDays`), whatever the server's clock: the server decides
 * the day itself when it is sent.
 */
export function isStale(player: Player, now: number): boolean {
  if (player.finishedAt !== null) return addDays(dayOf(player.startedAt), 1) < dayOf(now);
  if (player.pausedAt !== null) return dayOf(player.pausedAt) !== dayOf(now);
  return now - Math.max(player.touchedAt, player.clock ?? 0) > AWAY_MOST_MS;
}

/** What Start asks about a workout already under way; null when none is, so it starts at once. */
export type StartAsk = Readonly<{ title: string; finished: boolean }>;

export function startAsk(current: Player | null): StartAsk | null {
  if (current === null) return null;
  return { title: current.workout.title, finished: current.finishedAt !== null };
}
