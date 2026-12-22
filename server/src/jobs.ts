// The server's jobs, run together every minute from main.ts's one timer, with the clock as an
// argument so a test runs them at any instant. Each is safe on two servers at once, by a claim in
// the database: the round-up's line (chat/round-up.ts), a receipt's claim and the day's trained_today
// row (push/jobs.ts), an erase's claim (people/erase.ts), an owed room call's claim
// (groups/room-work.ts), a warm-up for a group that waits (groups/warm-up.ts: the group's row lock),
// a season's line (groups/season-lines.ts: the line's unique index), the week's challenge row
// (challenges/week.ts), a group's weeks counted (usage/totals-store.ts: the group's row lock and the
// last week kept on it), a week plan's day (plans/week-job.ts: the row deleted), a big night's push
// (big-nights/jobs.ts: pushed_at), a league week's crown (leagues/crowns.ts: its row in league_crowns); deleting old reports, big nights two days past, old plans (plans/store.ts), drafts' receipts past a
// day (drafts/receipts.ts), the dinners of old weeks (dinners/store.ts) and a group's (dinners/group-store.ts), photos past their time (photos/jobs.ts) or the hashes of erased
// accounts past theirs (people/erased.ts), or shared percents and shared steps and distance past theirs (weight/store.ts, activity/store.ts), or
// starts of a workout past theirs (training/store.ts), or rooms to train in a day past theirs (together/jobs.ts; ending one is an update under its lock), or a season's goal past its own (goals/store.ts), twice
// deletes nothing more; the pictures of the moves (moves/job.ts: one exercise a run, by a claim),
// the moves library (library/job.ts: one page of the copy a run, by a claim) and the foods of the
// library's recipes (catalogue/library-foods.ts: reading one twice keeps the same values), last, as
// they wait on another site. One job's failure never stops the others.

import { forgetBigNights, pushBigNights } from './big-nights/jobs.js';
import { readLibraryFoods } from './catalogue/library-foods.js';
import { runChallenges } from './challenges/week.js';
import { expirePhotos } from './photos/jobs.js';
import { runRoundUps } from './chat/round-up.js';
import type { AppDeps } from './deps.js';
import { errorKindOf } from './logger.js';
import { payOwedRooms } from './groups/room-work.js';
import { giveLeagueCrowns } from './leagues/crowns.js';
import { writeSeasonLines } from './groups/season-lines.js';
import { startWarmUps } from './groups/warm-up.js';
import { refreshLibrary } from './library/job.js';
import { refreshMoves } from './moves/job.js';
import { finishErases } from './people/erase.js';
import { PLANS_KEPT_DAYS } from './plans/store.js';
import { turnWeekPlans } from './plans/week-job.js';
import { pushTrainedToday, readReceipts } from './push/jobs.js';
import { countWeeks } from './usage/jobs.js';
import { endRooms, forgetRooms } from './together/jobs.js';

/** How often main.ts runs them. */
export const JOBS_EVERY_MS = 60_000;
const DAY_MS = 86_400_000;

/** Deletes the reports older than REPORT_RETENTION_DAYS. */
export async function deleteOldReports(deps: Pick<AppDeps, 'safety' | 'log'>, now: Date): Promise<void> {
  const deleted = await deps.safety.reports.deleteBefore(new Date(now.getTime() - deps.safety.reportRetentionDays * DAY_MS));
  if (deleted > 0) deps.log.info('reports.deleted', { count: deleted });
}

/** Deletes the plans for days more than PLANS_KEPT_DAYS before today (UTC: a day either way of a
 * group's clock is no matter at a week). */
export async function deleteOldPlans(deps: Pick<AppDeps, 'chat' | 'log'>, now: Date): Promise<void> {
  const before = new Date(now.getTime() - PLANS_KEPT_DAYS * DAY_MS).toISOString().slice(0, 10);
  const deleted = await deps.chat.plans.deleteBefore(before, now);
  if (deleted > 0) deps.log.info('plans.deleted', { count: deleted });
}

/** Deletes the dinners kept for a week that ended more than DINNERS_KEPT_DAYS ago (UTC, as for plans). */
export async function deleteOldDinners(deps: Pick<AppDeps, 'chat' | 'log'>, now: Date): Promise<void> {
  const deleted = await deps.chat.dinners.deleteOld(now.toISOString().slice(0, 10));
  if (deleted > 0) deps.log.info('dinners.expired', { count: deleted });
}

/** Deletes a group's dinners 14 days after their week, on the group's own clock. */
export async function deleteOldGroupDinners(deps: Pick<AppDeps, 'chat' | 'log'>, now: Date): Promise<void> {
  const deleted = await deps.chat.dinners.group.deleteOld(now);
  if (deleted > 0) deps.log.info('dinners.expired', { count: deleted });
}

/** Deletes the shared percents of a season the group has moved on from, or that ended 30 days ago. */
export async function expireWeightShares(deps: Pick<AppDeps, 'weights' | 'log'>, now: Date): Promise<void> {
  const deleted = await deps.weights.expire(now);
  if (deleted > 0) deps.log.info('weight_shares.expired', { count: deleted });
}

/** Deletes the shared steps and distance totals of a season the group has moved on from, or that ended
 * 30 days ago. */
export async function expireActivityWeeks(deps: Pick<AppDeps, 'activity' | 'log'>, now: Date): Promise<void> {
  const deleted = await deps.activity.expire(now);
  if (deleted > 0) deps.log.info('activity_weeks.expired', { count: deleted });
}

/** Deletes the starts of a workout past TRAINING_KEPT_MS. */
export async function forgetTraining(deps: Pick<AppDeps, 'training' | 'log'>, now: Date): Promise<void> {
  const deleted = await deps.training.forget(now);
  if (deleted > 0) deps.log.info('training_now.expired', { count: deleted });
}

/** Deletes the goals (and their figures) of a season the group has moved on from, or whose time is up. */
export async function expireGoals(deps: Pick<AppDeps, 'goals' | 'log'>, now: Date): Promise<void> {
  const deleted = await deps.goals.expire(now);
  if (deleted > 0) deps.log.info('goals.expired', { count: deleted });
}

export async function runJobs(deps: AppDeps, now: Date): Promise<void> {
  const jobs: readonly (readonly [string, () => Promise<void>])[] = [
    ['warm-ups', () => startWarmUps(deps, now)],
    ['season-lines', () => writeSeasonLines(deps, now)],
    ['round-up', () => runRoundUps(deps, now)],
    ['trained-today', () => pushTrainedToday(deps, now)],
    ['challenges', () => runChallenges(deps, now)],
    ['plans', () => deleteOldPlans(deps, now)],
    ['week-plans', () => turnWeekPlans(deps, now)],
    ['big-nights', () => pushBigNights(deps, now)],
    ['big-nights-gone', () => forgetBigNights(deps, now)],
    ['draft-receipts', () => deps.chat.receipts.deleteOld(now).then(() => undefined)],
    ['dinners', () => deleteOldDinners(deps, now)],
    ['group-dinners', () => deleteOldGroupDinners(deps, now)],
    ['receipts', () => readReceipts(deps, now)],
    ['reports', () => deleteOldReports(deps, now)],
    ['erases', () => finishErases(deps, now)],
    ['rooms-owed', () => payOwedRooms(deps, now)],
    ['erased-accounts', () => deps.erasing.forgetErased(now).then(() => undefined)],
    ['photos', () => expirePhotos(deps, now)],
    ['weight-shares', () => expireWeightShares(deps, now)],
    ['activity-weeks', () => expireActivityWeeks(deps, now)],
    ['training-now', () => forgetTraining(deps, now)],
    ['together', () => endRooms(deps, now)],
    ['together-gone', () => forgetRooms(deps, now)],
    ['usage', () => countWeeks(deps, now)],
    ['league-crowns', () => giveLeagueCrowns(deps, now)],
    ['goals', () => expireGoals(deps, now)],
    ['moves', () => refreshMoves(deps, now)],
    ['library', () => refreshLibrary(deps, now)],
    ['library-foods', () => readLibraryFoods(deps, now)],
  ];
  for (const [call, job] of jobs) {
    try {
      await job();
    } catch (error) {
      deps.log.error('job.failed', { call, kind: errorKindOf(error) });
    }
  }
}
