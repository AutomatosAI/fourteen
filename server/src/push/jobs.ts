// Push's two jobs, run every minute from main.ts's one timer, each safe on two servers at once:
//
// - Receipts: Expo's tickets whose receipts are due (about 15 minutes after the push) are claimed in
//   the database (a claim older than RECEIPT_CLAIM_MS can be taken over), read in one call, and
//   forgotten; a token Expo says is not registered is deleted. Pushes and tickets older than
//   KEEP_PUSHES_MS are forgotten.
// - trained_today: from 18:00 to 19:00 on a group's clock, on a day of its season, once a day (the
//   push_days row is the claim), each member who shares check-ins and has none today is told how
//   many have trained, when at least one has.

import type { AppDeps } from '../deps.js';
import { sharingOf } from '../groups/sharing.js';
import type { GroupState } from '../groups/store.js';
import { errorKindOf } from '../logger.js';
import { groupInputOf } from '../routes/today.js';
import { localNowOf } from '../scoring/index.js';
import { PushError } from './expo.js';
import { sendPush, type PushDeps } from './send.js';

export const RECEIPT_CLAIM_MS = 10 * 60_000;
export const RECEIPTS_A_RUN = 1000;
export const KEEP_PUSHES_MS = 2 * 86_400_000;
/** trained_today goes from this minute of the group's day, for an hour. */
export const TRAINED_TODAY_FROM = 18 * 60;
const TRAINED_TODAY_UNTIL = TRAINED_TODAY_FROM + 60;

export type PushJobDeps = PushDeps & Pick<AppDeps, 'days' | 'chat'>;

export async function readReceipts(deps: PushJobDeps, now: Date): Promise<void> {
  await deps.push.store.forgetBefore(new Date(now.getTime() - KEEP_PUSHES_MS));
  const tickets = await deps.push.store.claimTickets(now, RECEIPT_CLAIM_MS, RECEIPTS_A_RUN);
  if (tickets.length === 0) return;
  let receipts;
  try {
    receipts = await deps.push.expo.receipts(tickets.map((ticket) => ticket.ticketId));
  } catch (error) {
    if (!(error instanceof PushError)) throw error;
    deps.log.warn('push.failed', { call: 'receipts', kind: error.kind, ...(error.status === null ? {} : { status: error.status }) });
    return;
  }
  const gone = tickets.filter((ticket) => receipts.get(ticket.ticketId) === 'gone');
  for (const ticket of gone) await deps.push.store.dropToken(ticket.token);
  await deps.push.store.ticketsDone(tickets.filter((ticket) => receipts.has(ticket.ticketId)).map((ticket) => ticket.ticketId));
  deps.log.info('push.receipts', { count: receipts.size });
  if (gone.length > 0) deps.log.info('push.token_dropped', { count: gone.length });
}

async function trainedTodayIn(deps: PushJobDeps, state: GroupState, now: Date): Promise<void> {
  const local = localNowOf(now, state.timeZone);
  const { startsOn, endsOn } = state.season;
  if (local.minutes < TRAINED_TODAY_FROM || local.minutes >= TRAINED_TODAY_UNTIL) return;
  if (local.date < startsOn || local.date > endsOn) return;
  const input = await groupInputOf(deps, state, now);
  const sharers = state.members.filter((member) => sharingOf(member).checkIns);
  const trainedIds = new Set(input.people.filter((person) => person.checkIns.has(local.date)).map((person) => person.memberId));
  const trained = sharers.filter((member) => trainedIds.has(member.memberId));
  const rest = sharers.filter((member) => !trainedIds.has(member.memberId));
  if (trained.length === 0 || rest.length === 0) return;
  if (!(await deps.push.store.claimDay(state.id, local.date, 'trained_today'))) return;
  await sendPush(deps, {
    kind: 'trained_today',
    groupId: state.id,
    trained: trained.length,
    total: sharers.length,
    to: rest.map((member) => member.personId),
  });
}

export async function pushTrainedToday(deps: PushJobDeps, now: Date): Promise<void> {
  for (const groupId of await deps.chat.roundUps.groupsAround(now)) {
    try {
      await trainedTodayIn(deps, await deps.groups.stateOf(groupId, now), now);
    } catch (error) {
      deps.log.warn('job.failed', { group: groupId, call: 'trained-today', kind: errorKindOf(error) });
    }
  }
}
