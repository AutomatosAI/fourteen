// The week read from the phone's store for a coach (US-305): only the kinds the phone already reads
// (workouts while they check in by themselves; hours asleep, resting heart rate and steps once the
// person asked for each on Me). Nothing new is asked of Health. A kind the store does not allow, or
// that cannot be read, is null; a read that ends after the person left gives nothing
// (src/session/generation.ts). A read that takes longer than a moment gives nothing too: a message
// never waits on Health (withinLimit). Nothing is logged but a failure's class. Pure over its port.

import type { HealthKind, HealthPort } from '../health/types';
import { addDays } from '../lib/calendar';
import { localMidnightOf } from '../lib/local-day';
import { logger } from '../lib/logger';
import { hoursByNight } from '../health-more/records';
import type { Live } from '../session/generation';
import { WEEK_DAYS, weekOf, type CoachWeek, type WeekRead } from './week';

/** The longest a message waits for the week before it goes without it. */
export const WEEK_READ_LIMIT_MS = 1500;

/** The kinds the phone reads now, as the app remembers them. */
export type WeekKinds = Readonly<{
  workouts: boolean;
  sleep: boolean;
  restingHeart: boolean;
  steps: boolean;
}>;

export type WeekContext = Readonly<{
  port: Pick<HealthPort, 'canRead' | 'workouts' | 'stepsByDay' | 'sleepSpans' | 'restingHeart'>;
  kinds: WeekKinds;
  /** The phone's own date today (YYYY-MM-DD). */
  today: string;
  nowMs: number;
  live: Live;
}>;

const classOf = (error: unknown) => (error instanceof Error ? error.name : typeof error);

async function readKind<T>(
  ctx: WeekContext,
  kind: HealthKind,
  wanted: boolean,
  read: () => Promise<T>,
): Promise<T | null> {
  if (!wanted) return null;
  try {
    return (await ctx.port.canRead(kind)) ? await read() : null;
  } catch (error) {
    logger.warn('[coach-week] could not read from Health', classOf(error));
    return null;
  }
}

/** The seven days to today, and a day before for a night that began then. */
function range(ctx: WeekContext) {
  const first = addDays(ctx.today, -WEEK_DAYS);
  const days = Array.from({ length: WEEK_DAYS }, (_, index) =>
    addDays(ctx.today, index - (WEEK_DAYS - 1)),
  );
  return { from: new Date(localMidnightOf(first)), to: new Date(ctx.nowMs), days };
}

/** What the phone reads of the week now; null when it reads none of it, or the person left. */
export async function readWeek(ctx: WeekContext): Promise<CoachWeek | null> {
  const { from, to, days } = range(ctx);
  const weekStart = new Date(localMidnightOf(days[0] ?? ctx.today));
  const [workouts, sleep, restingHeart, steps] = await Promise.all([
    readKind(ctx, 'workouts', ctx.kinds.workouts, () => ctx.port.workouts(weekStart, to)),
    readKind(ctx, 'sleep', ctx.kinds.sleep, () => ctx.port.sleepSpans(from, to)),
    readKind(ctx, 'restingHeart', ctx.kinds.restingHeart, () => ctx.port.restingHeart(from, to)),
    readKind(ctx, 'steps', ctx.kinds.steps, () => ctx.port.stepsByDay(days)),
  ]);
  if (!ctx.live()) return null;
  const read: WeekRead = {
    workouts,
    sleepHours: sleep === null ? null : hoursByNight(sleep),
    restingHeart,
    steps,
  };
  return weekOf(read, ctx.today, ctx.nowMs);
}

/** The work's answer, or `fallback` once `ms` have passed (the work is left to end unheard). */
export function withinLimit<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  const settled = work.catch(() => fallback);
  return Promise.race([settled, late]).finally(() => clearTimeout(timer));
}
