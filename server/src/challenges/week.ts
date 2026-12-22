// The week's challenge as the server runs it (PRD-002 US-206): set at 08:00 on the group's clock on
// the week's first day in the season (Monday, or the day a season starts midweek), however short
// the week, and kept by that day (the key the season's crown and round-up use); its
// `challenge_done` lines put right from who has done it now, after a check-in is written or taken
// back and by the minute's jobs; and the owner's one swap a week. The season is read only through
// the group's state and the scoring's helpers.
//
// Setting is safe on two servers: the pick is the same on both (challenges/pick.ts) and the row is
// the claim (challenges/store.ts). A week's lines are synced while its check-ins can still change:
// the current week, and the one before while its last day is open (until noon the day after).

import type { AppDeps } from '../deps.js';
import type { GroupState } from '../groups/store.js';
import { errorKindOf } from '../logger.js';
import { groupInputOf } from '../routes/today.js';
import { sendPush } from '../push/send.js';
import { dayStateOf, localNowOf, type LocalNow } from '../scoring/calendar.js';
import { peopleForCoach } from '../scoring/health-connect.js';
import type { PersonRecord } from '../scoring/person.js';
import { currentWeekOf, seasonStateOf, weeksOf, type Week } from '../scoring/weeks.js';
import type { ChallengeKind } from './kinds.js';
import { pickKind, swapKind } from './pick.js';
import { isSettledForGroup, weekDoneOf } from './score.js';
import type { Challenge, DoneLines } from './store.js';

export type WeekDeps = Pick<AppDeps, 'chat' | 'days' | 'groups' | 'push' | 'log' | 'now' | 'later'>;

/** The minute of the week's first day a challenge is set at. */
export const CHALLENGE_SET_FROM = 8 * 60;

/** The season's week with a challenge now: the current one, while the season runs. */
export function challengeWeekOf(state: GroupState, local: LocalNow): Week | null {
  if (seasonStateOf(state.season, local.date) !== 'running') return null;
  return currentWeekOf(state.season, local);
}

/** Whether the week's challenge is due: 08:00 on its first day in the season, or later. */
export const isDue = (week: Week, local: LocalNow): boolean =>
  local.date > week.startsOn || (local.date === week.startsOn && local.minutes >= CHALLENGE_SET_FROM);

/** The kind of the season's week before, so this week's is never the same: none for its first week.
 * Weeks are keyed by their first day in the season, as the season's crown and round-up are. */
export async function previousKindOf(deps: Pick<AppDeps, 'chat'>, state: GroupState, week: Week): Promise<ChallengeKind | null> {
  const before = weeksOf(state.season).find((one) => one.number === week.number - 1);
  return before === undefined ? null : ((await deps.chat.challenges.challengeOn(state.id, before.startsOn))?.kind ?? null);
}

async function setIfDue(deps: WeekDeps, state: GroupState, local: LocalNow, at: Date): Promise<void> {
  const week = challengeWeekOf(state, local);
  if (week === null || !isDue(week, local)) return;
  if ((await deps.chat.challenges.challengeOn(state.id, week.startsOn)) !== null) return;
  const kind = pickKind(state.id, week.startsOn, week, await previousKindOf(deps, state, week));
  const lineId = await deps.chat.challenges.set(state.id, week.startsOn, kind, at);
  if (lineId === null) return; // another server set it
  deps.log.info('challenge.set', { group: state.id, kind });
  await sendPush(deps, { kind: 'challenge_set', groupId: state.id, itemId: lineId });
}

/** The weeks whose check-ins can still change: begun, and their last day not closed. */
function openWeeksOf(state: GroupState, local: LocalNow): Week[] {
  return weeksOf(state.season).filter((week) => week.startsOn <= local.date && dayStateOf(week.endsOn, local) !== 'closed');
}

async function syncWeek(deps: WeekDeps, state: GroupState, challenge: Challenge, week: Week, people: readonly PersonRecord[], at: Date) {
  const linesOf = (from: readonly PersonRecord[]): DoneLines => {
    const done = weekDoneOf(challenge.kind, from, state.timeZone, week);
    return { members: done.members, group: done.group?.met === true };
  };
  const [done, forCoach] = [linesOf(people), linesOf(peopleForCoach(people))];
  await deps.chat.challenges.syncDone(state.id, week.startsOn, challenge.kind, { ...done, forCoach }, at);
}

/** Puts the open weeks' `challenge_done` lines right for the group. */
export async function syncChallenges(deps: WeekDeps, state: GroupState, at: Date): Promise<void> {
  const weeks = openWeeksOf(state, localNowOf(at, state.timeZone));
  const challenges = await deps.chat.challenges.challengesIn(
    state.id,
    weeks.map((week) => week.startsOn),
  );
  if (challenges.length === 0) return;
  const { people } = await groupInputOf(deps, state, at);
  for (const challenge of challenges) {
    const week = weeks.find((one) => one.startsOn === challenge.weekStartsOn);
    if (week !== undefined) await syncWeek(deps, state, challenge, week, people, at);
  }
}

/** After a check-in is written or taken back: the group's lines put right once the answer is sent. */
export function syncChallengesLater(deps: WeekDeps, groupId: string): void {
  deps.later.run('challenge', async () => {
    const at = deps.now();
    await syncChallenges(deps, await deps.groups.stateOf(groupId, at), at);
  });
}

/** The minute's job: each group with a season around now gets its week's challenge when it is due,
 * and its lines put right. One group's failure never stops the others. */
export async function runChallenges(deps: WeekDeps, now: Date): Promise<void> {
  for (const groupId of await deps.chat.roundUps.groupsAround(now)) {
    try {
      const state = await deps.groups.stateOf(groupId, now);
      await setIfDue(deps, state, localNowOf(now, state.timeZone), now);
      await syncChallenges(deps, state, now);
    } catch (error) {
      deps.log.warn('job.failed', { group: groupId, call: 'challenges', kind: errorKindOf(error) });
    }
  }
}

export type Swap = 'swapped' | 'settled';

/** The owner's swap of this week's challenge: once a week, while nobody who shares check-ins has done
 * it. Every member's line is put right for the new kind after it, a private member's too. */
export async function swapChallenge(deps: WeekDeps, state: GroupState, at: Date): Promise<Swap> {
  const local = localNowOf(at, state.timeZone);
  const week = challengeWeekOf(state, local);
  const challenge = week === null ? null : await deps.chat.challenges.challengeOn(state.id, week.startsOn);
  if (week === null || challenge === null || challenge.swapped) return 'settled';
  const { people } = await groupInputOf(deps, state, at);
  if (isSettledForGroup(challenge.kind, people, state.timeZone, week)) return 'settled';
  const to = swapKind(challenge.kind, week, await previousKindOf(deps, state, week));
  if (to === null || !(await deps.chat.challenges.swap(state.id, week.startsOn, challenge.kind, to))) return 'settled';
  deps.log.info('challenge.swapped', { group: state.id, kind: to });
  await syncWeek(deps, state, { ...challenge, kind: to, swapped: true }, week, people, at);
  return 'swapped';
}
