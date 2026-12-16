// The `season` event line (docs/api.md, "A season that starts any day"): a job run every minute
// (jobs.ts), with the clock as an argument, so a test runs it at any instant with no timer.
//
// A season the owner added gets one line when its first day begins on the group's clock (or the
// first run after, while it is still running, if no server was up at midnight). So does the season a
// group was started with when a warm-up ran before it (groups/warm-up.ts): everyone starts at nothing
// again. Begun on the day the group was made, it gets none (its added_at is null), and neither does
// a warm-up. The candidates are read with a day either side in UTC dates; each group's current
// season is then read on its own clock, and only a running one is written. The line's unique index
// (one a group and first day) is the claim, so two servers at once write it once; a season that
// starts today at the owner's tap has its line written by the route, and the job then writes
// nothing.

import type { AppDeps } from '../deps.js';
import { errorKindOf } from '../logger.js';
import { seasonStateOf } from '../scoring/weeks.js';
import { seasonBefore } from './current-season.js';

export type SeasonLineDeps = Pick<AppDeps, 'groups' | 'chat' | 'log'>;

async function lineFor(deps: SeasonLineDeps, groupId: string, now: Date): Promise<void> {
  const state = await deps.groups.stateOf(groupId, now);
  const { season } = state;
  const begins = season.addedAt !== null || seasonBefore(state.seasons, season)?.warmUp === true;
  if (!begins || season.warmUp || seasonStateOf(season, state.today) !== 'running') return;
  const written = await deps.chat.events.seasonLine(groupId, { startsOn: season.startsOn, endsOn: season.endsOn }, now);
  if (written) deps.log.info('season.begun', { group: groupId });
}

/** One run of the job at `now`. One group's failure never stops the others. */
export async function writeSeasonLines(deps: SeasonLineDeps, now: Date): Promise<void> {
  for (const groupId of await deps.groups.seasonLineCandidates(now)) {
    try {
      await lineFor(deps, groupId, now);
    } catch (error) {
      deps.log.warn('job.failed', { group: groupId, call: 'season-lines', kind: errorKindOf(error) });
    }
  }
}
