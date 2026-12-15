// The week's challenge as Today shows it (docs/api.md, "The week's challenge"), and how many the
// person has done this season. The reader's own progress always shows; another member shows in
// `doneBy` only while they share check-ins and neither of the two blocked the other. The group's
// challenge (everyone_trains) lists the counted members who have trained.
//
// `canSwap` is true only for the group's owner, while nobody who shares check-ins has done it (a
// member who keeps theirs private never shows through it: challenges/score.ts isSettledForGroup), it
// has not been swapped this week and there is a kind to swap to.

import type { View } from '../chat/visible.js';
import type { AppDeps } from '../deps.js';
import type { GroupState } from '../groups/store.js';
import type { PersonId } from '../people/ids.js';
import { localNowOf } from '../scoring/calendar.js';
import type { GroupInput } from '../scoring/group.js';
import type { PersonRecord } from '../scoring/person.js';
import { currentWeekOf, weeksSoFar, type Week } from '../scoring/weeks.js';
import type { ChallengeKind } from './kinds.js';
import { swapKind } from './pick.js';
import { countedForGroup, isGroupKind, isSettledForGroup, personProgressOf, sessionsIn, weekDoneOf, type Progress } from './score.js';
import type { Challenge } from './store.js';
import { challengeWeekOf, previousKindOf } from './week.js';

export type MemberRef = Readonly<{ memberId: string; displayName: string; you: boolean }>;

export type ChallengeView = Readonly<{
  kind: ChallengeKind;
  endsOn: string;
  you: Progress | null;
  doneBy: readonly MemberRef[];
  group: Progress | null;
  canSwap: boolean;
}>;

export type Viewer = Readonly<{ personId: PersonId; memberId: string; view: View }>;

type ViewDeps = Pick<AppDeps, 'chat'>;

function refOf(state: GroupState, viewer: Viewer, memberId: string): MemberRef {
  const member = state.members.find((one) => one.memberId === memberId);
  return { memberId, displayName: member?.displayName ?? '', you: member?.personId === viewer.personId };
}

/** Whether the viewer may see a member's training: their own always; another's while they share
 * check-ins and neither blocked the other. */
export function seesTraining(viewer: Viewer, memberId: string): boolean {
  if (memberId === viewer.memberId) return true;
  return !viewer.view.privateCheckIns.has(memberId) && !viewer.view.apart.has(memberId);
}

function doneByOf(challenge: Challenge, input: GroupInput, week: Week, viewer: Viewer): string[] {
  if (!isGroupKind(challenge.kind)) return weekDoneOf(challenge.kind, input.people, input.zone, week).members.filter((id) => seesTraining(viewer, id));
  return countedForGroup(input.people, input.zone, week)
    .filter((person) => sessionsIn(person, input.zone, week).length > 0)
    .map((person) => person.memberId)
    .filter((id) => seesTraining(viewer, id));
}

async function canSwapOf(deps: ViewDeps, state: GroupState, challenge: Challenge, input: GroupInput, viewer: Viewer): Promise<boolean> {
  const owner = state.members.find((member) => member.memberId === viewer.memberId)?.role === 'owner';
  const week = challengeWeekOf(state, localNowOf(input.now, input.zone));
  if (!owner || challenge.swapped || week === null || week.startsOn !== challenge.weekStartsOn) return false;
  if (isSettledForGroup(challenge.kind, input.people, input.zone, week)) return false;
  return swapKind(challenge.kind, week, await previousKindOf(deps, state, week)) !== null;
}

/** This week's challenge as the viewer sees it, or null when the week has none (yet). */
export async function challengeTodayOf(deps: ViewDeps, state: GroupState, input: GroupInput, viewer: Viewer): Promise<ChallengeView | null> {
  const week = currentWeekOf(state.season, localNowOf(input.now, input.zone));
  const challenge = week === null ? null : await deps.chat.challenges.challengeOn(state.id, week.startsOn);
  if (week === null || challenge === null) return null;
  const me = input.people.find((person) => person.memberId === viewer.memberId);
  const done = weekDoneOf(challenge.kind, input.people, input.zone, week);
  return {
    kind: challenge.kind,
    endsOn: week.endsOn,
    you: me === undefined ? null : personProgressOf(challenge.kind, me, input.zone, week),
    doneBy: doneByOf(challenge, input, week, viewer).map((id) => refOf(state, viewer, id)),
    group: done.group,
    canSwap: await canSwapOf(deps, state, challenge, input, viewer),
  };
}

function doneByMe(challenge: Challenge, me: PersonRecord, input: GroupInput, week: Week): boolean {
  const done = weekDoneOf(challenge.kind, input.people, input.zone, week);
  if (!isGroupKind(challenge.kind)) return done.members.includes(me.memberId);
  return done.group?.met === true && sessionsIn(me, input.zone, week).length > 0;
}

/** How many of this season's challenges the viewer has done: their own, or the group's when the
 * group did it and they trained that week. */
export async function challengesDoneOf(deps: ViewDeps, state: GroupState, input: GroupInput, viewer: Viewer): Promise<number> {
  const me = input.people.find((person) => person.memberId === viewer.memberId);
  const weeks = weeksSoFar(state.season, localNowOf(input.now, input.zone));
  if (me === undefined || weeks.length === 0) return 0;
  const challenges = await deps.chat.challenges.challengesIn(
    state.id,
    weeks.map((week) => week.startsOn),
  );
  return challenges.filter((challenge) => {
    const week = weeks.find((one) => one.startsOn === challenge.weekStartsOn);
    return week !== undefined && doneByMe(challenge, me, input, week);
  }).length;
}
