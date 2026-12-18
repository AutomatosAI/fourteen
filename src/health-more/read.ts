// US-210's figures read from the phone's store, one kind at a time, into what a card shows: steps
// today and this week (Monday on), the latest session this week with a distance, last night's
// hours asleep and the latest resting heart rate, with "Since you stopped" beside the last two; and
// what Me's charts draw (series.ts): steps a day for the last 7 days, km in sessions for the last 4
// weeks, and hours asleep and resting heart rate for the last 14 days with the usual range before
// the season. With `wide` (Me's This month) the steps, the sleep and the resting heart rate go back
// thirty days instead.
// Nothing is read when the store does not allow the kind, nothing is answered when the person left
// while the read was going (src/session/generation.ts), and nothing is kept: the answer is for the
// screen only. Nothing is logged but a failure's class. Pure over its port; use-health-more.ts
// wires the app's.

import type { CheckInType } from '../today/schemas';
import type { HealthPort, MoreKind } from '../health/types';
import { addDays, weekOf } from '../lib/calendar';
import { localDateOf, localMidnightOf } from '../lib/local-day';
import { logger } from '../lib/logger';
import type { Live } from '../session/generation';
import { hoursByNight } from './records';
import {
  DISTANCE_WEEKS,
  lastDays,
  metresByDay,
  metresByWeek,
  MONTH_DAYS,
  NIGHTS,
  seriesOn,
  STEP_DAYS,
  usualBand,
  weekStarts,
  type Band,
  type Series,
  type Session,
  type WeekMetres,
} from './series';
import { BEFORE_DAYS, sinceYouStopped, type SideBySide } from './since';

export type Steps = Readonly<{ kind: 'steps'; today: number | null; week: number; days: Series }>;
export type Distance = Readonly<{
  kind: 'distance';
  type: CheckInType;
  day: string;
  metres: number;
  /** The newest session is in the last seven days: only then is its line shown. */
  recent: boolean;
  weeks: readonly WeekMetres[];
  /** Metres in sessions on each of the last seven days. */
  days: Series;
}>;
export type Sleep = Readonly<{
  kind: 'sleep';
  lastNight: number | null;
  since: SideBySide | null;
  nights: Series;
  band: Band | null;
}>;
export type Heart = Readonly<{
  kind: 'restingHeart';
  latest: number | null;
  since: SideBySide | null;
  days: Series;
  band: Band | null;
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
  /** Thirty days rather than the week's: read only while the month is on screen. */
  wide?: boolean;
  live: Live;
}>;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

async function readSteps(ctx: ReadContext): Promise<Steps | null> {
  const week = weekOf(ctx.today).filter((day) => day <= ctx.today);
  const last = lastDays(ctx.today, ctx.wide === true ? MONTH_DAYS : STEP_DAYS);
  const asked = [...new Set([...last, ...week])].sort();
  const days = await ctx.port.stepsByDay(asked);
  if (days.length === 0) return null;
  const today = days.find((each) => each.day === ctx.today)?.value ?? null;
  const inWeek = days.filter((each) => week.includes(each.day));
  const total = inWeek.reduce((sum, each) => sum + each.value, 0);
  return { kind: 'steps', today, week: total, days: seriesOn(days, last) };
}

type Went = Session & Readonly<{ type: CheckInType; at: number }>;

/** Each session from the first of the last weeks with a distance, read side by side. */
async function sessionsWent(ctx: ReadContext, starts: readonly string[]): Promise<readonly Went[]> {
  const from = new Date(localMidnightOf(starts[0] ?? ctx.today));
  const workouts = await ctx.port.workouts(from, new Date(ctx.nowMs));
  const metres = await Promise.all(workouts.map((workout) => ctx.port.sessionDistance(workout)));
  return workouts.flatMap((workout, index) => {
    const each = metres[index];
    if (each === null || each === undefined) return [];
    const at = workout.startedAt.getTime();
    return [{ day: localDateOf(workout.startedAt), metres: each, type: workout.type, at }];
  });
}

/** The newest session with a distance, whether it is of the last seven days, and km by week. */
async function readDistance(ctx: ReadContext): Promise<Distance | null> {
  if (!(await ctx.port.canRead('workouts'))) return null;
  const starts = weekStarts(ctx.today, DISTANCE_WEEKS);
  const went = await sessionsWent(ctx, starts);
  const newest = [...went].sort((a, b) => b.at - a.at)[0];
  if (newest === undefined) return null;
  const { type, day, metres } = newest;
  const recent = day >= addDays(ctx.today, -(STEP_DAYS - 1));
  const weeks = metresByWeek(went, starts);
  const days = metresByDay(went, lastDays(ctx.today, STEP_DAYS));
  return { kind: 'distance', type, day, metres, recent, weeks, days };
}

/** How many days sleep and resting heart rate are charted over. */
const nightsOf = (ctx: ReadContext) => (ctx.wide === true ? MONTH_DAYS : NIGHTS);

/** From the earlier of the last days charted and the two weeks before the season, to now. */
function longRange(ctx: ReadContext): Readonly<{ from: Date; to: Date }> {
  const charted = addDays(ctx.today, -(nightsOf(ctx) - 1));
  const before = ctx.startsOn === null ? charted : addDays(ctx.startsOn, -BEFORE_DAYS);
  const first = before < charted ? before : charted;
  return { from: new Date(localMidnightOf(first)), to: new Date(ctx.nowMs) };
}

const sinceOf = (ctx: ReadContext, figures: Parameters<typeof sinceYouStopped>[0]) =>
  ctx.startsOn === null ? null : sinceYouStopped(figures, ctx.startsOn, ctx.today);

async function readSleep(ctx: ReadContext): Promise<Sleep | null> {
  const { from, to } = longRange(ctx);
  const nights = hoursByNight(await ctx.port.sleepSpans(from, to));
  if (nights.length === 0) return null;
  const lastNight = nights.find((each) => each.day === ctx.today)?.value ?? null;
  return {
    kind: 'sleep',
    lastNight,
    since: sinceOf(ctx, nights),
    nights: seriesOn(nights, lastDays(ctx.today, nightsOf(ctx))),
    band: usualBand(nights, ctx.startsOn, ctx.today),
  };
}

async function readHeart(ctx: ReadContext): Promise<Heart | null> {
  const { from, to } = longRange(ctx);
  const days = await ctx.port.restingHeart(from, to);
  const latest = days.at(-1);
  if (latest === undefined) return null;
  return {
    kind: 'restingHeart',
    latest: latest.value,
    since: sinceOf(ctx, days),
    days: seriesOn(days, lastDays(ctx.today, nightsOf(ctx))),
    band: usualBand(days, ctx.startsOn, ctx.today),
  };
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
