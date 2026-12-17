// The weekly counts' job (docs/api.md, "The weekly counts"): each group's final weeks made into totals
// and their marks deleted (totals-store.ts: once, whichever server runs it and however late), and the
// totals past their two years deleted. One group's failure is logged by its class and never stops the
// others; it is tried again at the next run. The log holds counts of groups and totals only.

import type { AppDeps } from '../deps.js';
import { errorKindOf } from '../logger.js';

type Deps = Pick<AppDeps, 'usage' | 'log'>;

export async function countWeeks(deps: Deps, now: Date): Promise<void> {
  const { totals } = deps.usage;
  let counted = 0;
  for (const groupId of await totals.groupsDue(now)) {
    try {
      if ((await totals.countGroup(groupId, now)) > 0) counted += 1;
    } catch (error) {
      deps.log.error('job.failed', { group: groupId, call: 'usage-totals', kind: errorKindOf(error) });
    }
  }
  if (counted > 0) deps.log.info('usage.totalled', { count: counted });
  const expired = await totals.expire(now);
  if (expired > 0) deps.log.info('usage.expired', { count: expired });
}
