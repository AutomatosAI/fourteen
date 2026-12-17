// Big nights' two jobs, run every minute, each group on its own clock (docs/api.md, "Big nights"):
//
// - The push: from 16:00 to 17:00 on the day, once a night (pushed_at is the claim, so two servers send
//   one), the group is told "{Name}'s big night is tonight. Back them." A night told from 16:00 on its
//   own day is not pushed: the line has just told the group, and a night taken back and told again
//   never pushes twice. Nobody's push is kept for later: one in their quiet hours at 16:00 gets none.
// - The end: two days after its date a night goes, and its line becomes an empty removed one.

import type { AppDeps } from '../deps.js';
import { errorKindOf } from '../logger.js';
import { sendPush, type PushDeps } from '../push/send.js';
import { addDays, localDateOf, localNowOf } from '../scoring/calendar.js';
import type { UnpushedNight } from './store.js';

type Deps = PushDeps & Pick<AppDeps, 'chat'>;

/** The push goes from this minute of the group's day, for an hour. */
export const BIG_NIGHT_PUSH_FROM = 16 * 60;
const BIG_NIGHT_PUSH_UNTIL = BIG_NIGHT_PUSH_FROM + 60;
/** A told night goes this many days after its date. */
export const BIG_NIGHT_KEPT_DAYS = 2;
const DAY_MS = 86_400_000;

const utcDateOf = (now: Date, days: number): string => localDateOf(new Date(now.getTime() + days * DAY_MS), 'UTC');

function isPushDue(night: UnpushedNight, now: Date): boolean {
  const local = localNowOf(now, night.zone);
  if (local.date !== night.date || local.minutes < BIG_NIGHT_PUSH_FROM || local.minutes >= BIG_NIGHT_PUSH_UNTIL) return false;
  const told = localNowOf(night.toldAt, night.zone);
  return told.date < night.date || told.minutes < BIG_NIGHT_PUSH_FROM;
}

/** Pushes the nights whose hour it is. */
export async function pushBigNights(deps: Deps, now: Date): Promise<void> {
  for (const night of await deps.chat.bigNights.unpushed(utcDateOf(now, -1), utcDateOf(now, 1))) {
    if (!isPushDue(night, now)) continue;
    try {
      if (!(await deps.chat.bigNights.claimPush(night.memberId, night.date, now))) continue;
      await sendPush(deps, { kind: 'big_night', groupId: night.groupId, by: night.personId, itemId: night.lineId });
    } catch (error) {
      deps.log.warn('job.failed', { group: night.groupId, call: 'big-nights', kind: errorKindOf(error) });
    }
  }
}

/** Deletes the nights two days past, by each group's clock. */
export async function forgetBigNights(deps: Pick<AppDeps, 'chat' | 'log'>, now: Date): Promise<void> {
  let count = 0;
  for (const { groupId, zone } of await deps.chat.bigNights.groupsWithNightsUpTo(utcDateOf(now, 1 - BIG_NIGHT_KEPT_DAYS))) {
    count += await deps.chat.bigNights.forgetUpTo(groupId, addDays(localDateOf(now, zone), -BIG_NIGHT_KEPT_DAYS), now);
  }
  if (count > 0) deps.log.info('big_nights.deleted', { count });
}
