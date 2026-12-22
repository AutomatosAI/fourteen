// What the person reads of the season (signed in, behind the consent gate): Today, their own days
// and the boards. Each reads the group's records and hands them to the scoring (src/scoring/), with
// the server's clock and the group's zone: no number in an answer is worked out anywhere else.
//
// GET /v1/today       everything the Today place shows, with the pint button's follow-up, the
//                     count of the last seven days' presses (only the person's), the week's
//                     challenge, the challenges done this season and who is in today and
//                     tomorrow (challenges/view.ts, plans/view.ts), who else is training now
//                     (training/view.ts), the picture on the person's check-in of today (photos/),
//                     their own big night today, when they told a group (big-nights/), a room
//                     open in the group (together/) and what the group eats tonight (dinners/).
// GET /v1/me/days     the person's own days, from a date to a date (at most 92 days).
// GET /v1/boards      every board, the crowns, the season's end, the weight board (weight/board.ts:
//                     the shared percents' figures that count, never a score), the season week by
//                     week for the charts (scoring/history.ts) and the steps and distance boards
//                     (activity/board.ts: the week's totals of those who share them, never a score).
//
// Other members appear by memberId and display name only: never a person's id.

import type { Request, Response } from 'express';

import { challengesDoneOf, challengeTodayOf } from '../challenges/view.js';
import { viewFor } from '../chat/visible.js';
import type { AppDeps } from '../deps.js';
import { plansTodayOf } from '../plans/view.js';
import { daysQuery } from '../days/schemas.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest, noGroup } from '../http/failure.js';
import { seasonBefore } from '../groups/current-season.js';
import { sharingOf } from '../groups/sharing.js';
import { dinnerTonightOf } from '../dinners/group-today.js';
import type { GroupState, Season } from '../groups/store.js';
import type { Person } from '../people/store.js';
import { activityBoardOf } from '../activity/board.js';
import type { ActivityKind } from '../activity/store.js';
import type { TogetherToday } from '../together/schemas.js';
import { trainingNowOf } from '../training/view.js';
import { markLater, type MarkDeps } from '../usage/mark.js';
import { boardsOf, daysOf, historyOf, localDateOf, localNowOf, todayOf, type GroupInput } from '../scoring/index.js';
import { weightBoardOf } from '../weight/board.js';
import { pintFollowUpOf, pintLastSevenDaysOf } from './pint.js';
import { membershipOrRefuse } from './groups.js';
import { contextOrRefuse } from './days.js';
import { acrossGroups } from './today-several.js';
import { groupAskOf, queryWithoutGroup, type GroupAsk } from './which-group.js';

type Deps = Pick<AppDeps, 'groups' | 'days' | 'chat' | 'now' | 'safety'>;
type TodayDeps = Deps & Pick<AppDeps, 'photos' | 'training'>;

type Scoring = Readonly<{ input: GroupInput; memberId: string; state: GroupState }>;

/** The caller's group as the scoring takes it, and the caller's memberId. */
async function scoringOf(deps: Deps, person: Person, ask: GroupAsk): Promise<Scoring> {
  const membership = await membershipOrRefuse(deps, person, ask);
  const now = deps.now();
  const state = await deps.groups.stateOf(membership.groupId, now);
  const viewer = state.members.find((member) => member.personId === person.id);
  if (viewer === undefined) throw noGroup(); // left between the two reads
  return { input: await groupInputOf(deps, state, now), memberId: viewer.memberId, state };
}

/** A group as the scoring takes it: its current season (or the one named: the jobs write a season's
 * last crown after the next has begun), the season before it, its zone and its current members'
 * records, at `now`. */
export async function groupInputOf(
  deps: Pick<AppDeps, 'days'>,
  state: GroupState,
  now: Date,
  season: Season = state.season,
): Promise<GroupInput> {
  const people = await deps.days.recordsOf(
    state.id,
    state.members.map((member) => {
      const { checkIns, dryDays } = sharingOf(member);
      return { memberId: member.memberId, displayName: member.displayName, joinedAt: member.joinedAt, shares: { checkIns, dryDays } };
    }),
  );
  const { startsOn, endsOn, forfeit, sessionsTarget, dryDaysTarget } = season;
  const before = seasonBefore(state.seasons, season);
  return {
    season: { startsOn, endsOn, forfeit, sessionsTarget, dryDaysTarget },
    previous: before === null ? null : { startsOn: before.startsOn, endsOn: before.endsOn },
    zone: state.timeZone,
    now,
    people,
  };
}

/** The person's own told night today, whichever of their groups they told; only they read it here. */
async function bigNightOf(deps: TodayDeps, person: Person, today: string): Promise<Readonly<{ kind: string }> | null> {
  const kind = await deps.chat.bigNights.nightOn(person.id, today);
  return kind === null ? null : { kind };
}

/** Today's answer for the person in the group the ask means (GET /v1/today, and the challenge swap's
 * answer), with what is the person's own from all their groups (today-several.ts). */
export async function todayAnswerOf(deps: TodayDeps, person: Person, ask: GroupAsk): Promise<Readonly<Record<string, unknown>>> {
  const { input, memberId, state } = await scoringOf(deps, person, ask);
  const today = localDateOf(input.now, input.zone);
  const pint = { ...(await pintFollowUpOf(deps, person, today)), lastSevenDays: await pintLastSevenDaysOf(deps, person.id) };
  const viewer = { personId: person.id, memberId, view: await viewFor(deps, state, person.id) };
  const named = { groupId: state.id, memberId, date: today };
  const plans = await plansTodayOf(deps, state, localNowOf(input.now, input.zone), viewer);
  const own = await acrossGroups(deps, person, named, todayOf(input, memberId), plans, input.now);
  return {
    ...own.view,
    checkInPhoto: await deps.photos.store.checkInPhoto(memberId, today),
    pint,
    challenge: await challengeTodayOf(deps, state, input, viewer),
    challengesDone: await challengesDoneOf(deps, state, input, viewer),
    plans: own.plans,
    trainingNow: await trainingNowOf(deps, state, viewer, input.now),
    bigNight: await bigNightOf(deps, person, today),
    // PRD-009: training together is not built yet, so it says there is none
    together: null satisfies TogetherToday | null,
    dinnerTonight: await dinnerTonightOf(deps, state, viewer, today),
  };
}

export function getToday(deps: TodayDeps & MarkDeps) {
  return async (req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    const at = deps.now();
    res.status(200).json(await todayAnswerOf(deps, person, groupAskOf(req)));
    markLater(deps, { personId: person.id, mark: 'opened', at }); // the app asks for Today on every open
  };
}

type BoardsDeps = Deps & Pick<AppDeps, 'weights' | 'activity'>;

/** A steps or distance board for the board's week; null with no week, or nobody sharing it. */
async function activityBoard(deps: BoardsDeps, state: GroupState, kind: ActivityKind, week: string | null) {
  if (week === null) return null;
  return activityBoardOf(week, await deps.activity.sharedIn(state.id, kind, state.season.id, week), state.members);
}

export function getBoards(deps: BoardsDeps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { input, memberId, state } = await scoringOf(deps, personOf(res), groupAskOf(req));
    const boards = boardsOf(input, memberId);
    const weight = weightBoardOf(await deps.weights.sharedIn(state.id, state.season.id), state.members);
    const week = boards.week?.startsOn ?? null;
    const steps = await activityBoard(deps, state, 'steps', week);
    const distance = await activityBoard(deps, state, 'distance', week);
    res.status(200).json({ ...boards, weight, history: historyOf(input, memberId), steps, distance });
  };
}

export function getMyDays(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    const range = daysQuery.safeParse(queryWithoutGroup(req));
    if (!range.success) throw invalidRequest();
    const person = personOf(res);
    const now = deps.now();
    const context = await contextOrRefuse(deps, person, ask, now);
    const record = await deps.days.recordOf({
      memberId: context.memberId,
      displayName: person.displayName ?? '',
      joinedAt: context.joinedAt,
    });
    res.status(200).json({ days: daysOf(record, context.season, context.zone, now, range.data) });
  };
}
