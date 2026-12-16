// What the person reads of the season (signed in, behind the consent gate): Today, their own days
// and the boards. Each reads the group's records and hands them to the scoring (src/scoring/), with
// the server's clock and the group's zone: no number in an answer is worked out anywhere else.
//
// GET /v1/today       everything the Today place shows, with the pint button's follow-up, the
//                     count of the last seven days' presses (only the person's), the week's
//                     challenge, the challenges done this season and who is in today and
//                     tomorrow (challenges/view.ts, plans/view.ts), and the picture on the person's
//                     check-in of today (photos/).
// GET /v1/me/days     the person's own days, from a date to a date (at most 92 days).
// GET /v1/boards      every board, the crowns, the season's end, and the weight board (weight/board.ts:
//                     the shared percents' figures that count, never a score).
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
import type { GroupState, Season } from '../groups/store.js';
import type { Person } from '../people/store.js';
import { boardsOf, daysOf, localDateOf, localNowOf, todayOf, type GroupInput } from '../scoring/index.js';
import { weightBoardOf } from '../weight/board.js';
import { pintFollowUpOf, pintLastSevenDaysOf } from './pint.js';
import { membershipOrRefuse } from './groups.js';
import { contextOrRefuse } from './days.js';

type Deps = Pick<AppDeps, 'groups' | 'days' | 'chat' | 'now' | 'safety'>;
type TodayDeps = Deps & Pick<AppDeps, 'photos'>;

type Scoring = Readonly<{ input: GroupInput; memberId: string; state: GroupState }>;

/** The caller's group as the scoring takes it, and the caller's memberId. */
async function scoringOf(deps: Deps, person: Person): Promise<Scoring> {
  const membership = await membershipOrRefuse(deps, person);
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

/** Today's answer for the person (GET /v1/today, and the challenge swap's answer). */
export async function todayAnswerOf(deps: TodayDeps, person: Person): Promise<Readonly<Record<string, unknown>>> {
  const { input, memberId, state } = await scoringOf(deps, person);
  const today = localDateOf(input.now, input.zone);
  const pint = { ...(await pintFollowUpOf(deps, memberId, today)), lastSevenDays: await pintLastSevenDaysOf(deps, person.id) };
  const viewer = { personId: person.id, memberId, view: await viewFor(deps, state, person.id) };
  return {
    ...todayOf(input, memberId),
    checkInPhoto: await deps.photos.store.checkInPhoto(memberId, today),
    pint,
    challenge: await challengeTodayOf(deps, state, input, viewer),
    challengesDone: await challengesDoneOf(deps, state, input, viewer),
    plans: await plansTodayOf(deps, state, localNowOf(input.now, input.zone), viewer),
  };
}

export function getToday(deps: TodayDeps) {
  return async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json(await todayAnswerOf(deps, personOf(res)));
  };
}

export function getBoards(deps: Deps & Pick<AppDeps, 'weights'>) {
  return async (_req: Request, res: Response): Promise<void> => {
    const { input, memberId, state } = await scoringOf(deps, personOf(res));
    const weight = weightBoardOf(await deps.weights.sharedIn(state.id, state.season.id), state.members);
    res.status(200).json({ ...boardsOf(input, memberId), weight });
  };
}

export function getMyDays(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const range = daysQuery.safeParse(req.query);
    if (!range.success) throw invalidRequest();
    const person = personOf(res);
    const now = deps.now();
    const context = await contextOrRefuse(deps, person, now);
    const record = await deps.days.recordOf({
      memberId: context.memberId,
      displayName: person.displayName ?? '',
      joinedAt: context.joinedAt,
    });
    res.status(200).json({ days: daysOf(record, context.season, context.zone, now, range.data) });
  };
}
