// Who is training now, as Today's plan card shows it (PRD-004 US-413; docs/api.md GET /v1/today
// `trainingNow`): the others who started a workout in the last 90 minutes and tell the group. The
// list is the server's, so it is shown only from a read of the last half hour of the same day: what
// the phone held overnight, or with no signal, says nothing about now. "I'm in" for today is a plan
// for the part of the day it is. Pure.

import type { MemberRef } from '../group/member-ref';
import { listInWords } from '../lib/words';
import { readOnSameDay } from '../today/dry-card';
import type { PlanPart, Today } from '../today/schemas';
import { TRAINING_NOW_COPY } from './strings';

export const READ_FRESH_MS = 30 * 60_000;
/** The hours, on the phone's clock, midday and the evening begin at for a plan made now. */
const MIDDAY_FROM = 12;
const EVENING_FROM = 15;

export function trainingNowOf(
  input: Readonly<{ today: Today; nowMs: number; readAtMs: number }>,
): readonly MemberRef[] {
  const { today, nowMs, readAtMs } = input;
  if (!readOnSameDay(nowMs, readAtMs) || nowMs - readAtMs > READ_FRESH_MS) return [];
  return today.trainingNow.filter((member) => !member.you);
}

/** "Training now: Tom and Bob". */
export function trainingNowWords(members: readonly MemberRef[]): string {
  return TRAINING_NOW_COPY.line(listInWords(members.map((member) => member.displayName)));
}

/** The part of the day it is. */
export function partNow(nowMs: number): PlanPart {
  const hour = new Date(nowMs).getHours();
  if (hour < MIDDAY_FROM) return 'morning';
  return hour < EVENING_FROM ? 'midday' : 'evening';
}
