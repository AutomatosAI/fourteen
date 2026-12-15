// US-210's figures read from the phone's store, one kind at a time, into what a card shows: steps
// today and this week (Monday on), the latest session this week with a distance, last night's
// hours asleep and the latest resting heart rate, with "Since you stopped" beside the last two.
// Nothing is read when the store does not allow the kind, nothing is answered when the person left
// while the read was going (src/session/generation.ts), and nothing is kept: the answer is for the
// screen only. Nothing is logged but a failure's class. Pure over its port; use-health-more.ts
// wires the app's.

import type { CheckInType } from '../today/schemas';
import type { HealthPort, MoreKind, Workout } from '../health/types';
import { addDays, weekOf } from '../lib/calendar';
import { localDateOf, localMidnightOf } from '../lib/local-day';
import { logger } from '../lib/logger';
import type { Live } from '../session/generation';
import { hoursByNight } from './records';
import { BEFORE_DAYS, NOW_DAYS, sinceYouStopped, type SideBySide } from './since';

export type Steps = Readonly<{ kind: 'steps'; today: number | null; week: number }>;
export type Distance = Readonly<{
  kind: 'distance';
  type: CheckInType;
  day: string;
  metres: number;
}>;
export type Sleep = Readonly<{ kind: 'sleep'; lastNight: number | null; since: SideBySide | null }>;
export type Heart = Readonly<{
  kind: 'restingHeart';
  latest: number | null;
  since: SideBySide | null;
}>;
export type Found = Steps | Distance | Sleep | Heart;

export type ReadContext = Readonly<{
  port: Pick<
    HealthPort,
    'canRead' | 'workouts' | 'stepsByDay' | 'sessionDistance' | 'sleepSpans' | 'restingHeart'
  >;
  /** The phone's own date today (YYYY-MM-DD). */
  today: string;
  nowMs: number;
  /** The season's first day, or null when the phone does not know it yet. */
  startsOn: string | null;
  live: Live;
}>;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

async function readSteps(ctx: ReadContext): Promise<Steps | null> {
  const days = await ctx.port.stepsByDay(weekOf(ctx.today).filter((day) => day <= ctx.today));
  if (days.length === 0) return null;
  const today = days.find((each) => each.day === ctx.today)?.value ?? null;
  return { kind: 'steps', today, week: days.reduce((sum, each) => sum + each.value, 0) };
}

async function distanceOf(ctx: ReadContext, workout: Workout): Promise<Distance | null> {
  const metres = await ctx.port.sessionDistance(workout);
  if (metres === null) return null;
  return { kind: 'distance', type: workout.type, day: localDateOf(workout.startedAt), metres };
}

/** The newest of this week's sessions (the last seven days) that has a distance. */
async function readDistance(ctx: ReadContext): Promise<Distance | null> {
  if (!(await ctx.port.canRead('workouts'))) return null;
  const from = new Date(localMidnightOf(addDays(ctx.today, -(NOW_DAYS - 1))));
  const workouts = await ctx.port.workouts(from, new Date(ctx.nowMs));
  const newestFirst = [...workouts].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
  for (const workout of newestFirst) {
    const found = await distanceOf(ctx, workout);
    if (found !== null) return found;
  }
  return null;
}

/** From the earlier of the week before today and the two weeks before the season, to now. */
function longRange(ctx: ReadContext): Readonly<{ from: Date; to: Date }> {
  const week = addDays(ctx.today, -(NOW_DAYS - 1));
  const before = ctx.startsOn === null ? week : addDays(ctx.startsOn, -BEFORE_DAYS);
  const first = before < week ? before : week;
  return { from: new Date(localMidnightOf(first)), to: new Date(ctx.nowMs) };
}

const sinceOf = (ctx: ReadContext, figures: Parameters<typeof sinceYouStopped>[0]) =>
  ctx.startsOn === null ? null : sinceYouStopped(figures, ctx.startsOn, ctx.today);

async function readSleep(ctx: ReadContext): Promise<Sleep | null> {
  const { from, to } = longRange(ctx);
  const nights = hoursByNight(await ctx.port.sleepSpans(from, to));
  if (nights.length === 0) return null;
  const lastNight = nights.find((each) => each.day === ctx.today)?.value ?? null;
  return { kind: 'sleep', lastNight, since: sinceOf(ctx, nights) };
}

async function readHeart(ctx: ReadContext): Promise<Heart | null> {
  const { from, to } = longRange(ctx);
  const days = await ctx.port.restingHeart(from, to);
  const latest = days.at(-1);
  if (latest === undefined) return null;
  return { kind: 'restingHeart', latest: latest.value, since: sinceOf(ctx, days) };
}

const READERS: Readonly<Record<MoreKind, (ctx: ReadContext) => Promise<Found | null>>> =
  Object.freeze({
    steps: readSteps,
    distance: readDistance,
    sleep: readSleep,
    restingHeart: readHeart,
  });

/**
 * One kind's figures: null when the store does not allow it, has none, or could not be read, and
 * when the person left while it was read.
 */
export async function readKind(kind: MoreKind, ctx: ReadContext): Promise<Found | null> {
  try {
    if (!(await ctx.port.canRead(kind)) || !ctx.live()) return null;
    const found = await READERS[kind](ctx);
    return ctx.live() ? found : null;
  } catch (error) {
    logger.warn('[health] could not read from Health', classOf(error));
    return null;
  }
}
