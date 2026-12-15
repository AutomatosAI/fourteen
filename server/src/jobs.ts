// The server's jobs, run together every minute from main.ts's one timer, with the clock as an
// argument so a test runs them at any instant. Each is safe on two servers at once, by a claim in
// the database: the round-up's line (chat/round-up.ts), a receipt's claim and the day's trained_today
// row (push/jobs.ts), an erase's claim (people/erase.ts), an owed room call's claim
// (groups/room-work.ts), a season's line (groups/season-lines.ts: the line's unique index); deleting old reports, or the hashes of
// erased accounts past their time (people/erased.ts), twice deletes nothing more. One job's failure
// never stops the others.

import { runRoundUps } from './chat/round-up.js';
import type { AppDeps } from './deps.js';
import { errorKindOf } from './logger.js';
import { payOwedRooms } from './groups/room-work.js';
import { writeSeasonLines } from './groups/season-lines.js';
import { finishErases } from './people/erase.js';
import { pushTrainedToday, readReceipts } from './push/jobs.js';

/** How often main.ts runs them. */
export const JOBS_EVERY_MS = 60_000;
const DAY_MS = 86_400_000;

/** Deletes the reports older than REPORT_RETENTION_DAYS. */
export async function deleteOldReports(deps: Pick<AppDeps, 'safety' | 'log'>, now: Date): Promise<void> {
  const deleted = await deps.safety.reports.deleteBefore(new Date(now.getTime() - deps.safety.reportRetentionDays * DAY_MS));
  if (deleted > 0) deps.log.info('reports.deleted', { count: deleted });
}

export async function runJobs(deps: AppDeps, now: Date): Promise<void> {
  const jobs: readonly (readonly [string, () => Promise<void>])[] = [
    ['season-lines', () => writeSeasonLines(deps, now)],
    ['round-up', () => runRoundUps(deps, now)],
    ['trained-today', () => pushTrainedToday(deps, now)],
    ['receipts', () => readReceipts(deps, now)],
    ['reports', () => deleteOldReports(deps, now)],
    ['erases', () => finishErases(deps, now)],
    ['rooms-owed', () => payOwedRooms(deps, now)],
    ['erased-accounts', () => deps.erasing.forgetErased(now).then(() => undefined)],
  ];
  for (const [call, job] of jobs) {
    try {
      await job();
    } catch (error) {
      deps.log.error('job.failed', { call, kind: errorKindOf(error) });
    }
  }
}
