// What the person reads of the season (signed in, behind the consent gate): Today, their own days
// and the boards. Each reads the group's records and hands them to the scoring (src/scoring/), with
// the server's clock and the group's zone: no number in an answer is worked out anywhere else.
//
// GET /v1/today       everything the Today place shows, with the pint button's follow-up.
// GET /v1/me/days     the person's own days, from a date to a date (at most 92 days).
// GET /v1/boards      every board, the crowns, and the season's end.
//
// Other members appear by memberId and display name only: never a person's id.

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { daysQuery } from '../days/schemas.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest, noGroup } from '../http/failure.js';
import type { GroupState } from '../groups/store.js';
import type { Person } from '../people/store.js';
import { boardsOf, daysOf, localDateOf, todayOf, type GroupInput } from '../scoring/index.js';
import { pintFollowUpOf } from './pint.js';
import { membershipOrRefuse } from './groups.js';
import { contextOrRefuse } from './days.js';

type Deps = Pick<AppDeps, 'groups' | 'days' | 'chat' | 'now'>;

type Scoring = Readonly<{ input: GroupInput; memberId: string }>;

/** The caller's group as the scoring takes it, and the caller's memberId. */
async function scoringOf(deps: Deps, person: Person): Promise<Scoring> {
  const membership = await membershipOrRefuse(deps, person);
  const now = deps.now();
  const state = await deps.groups.stateOf(membership.groupId, now);
  const viewer = state.members.find((member) => member.personId === person.id);
  if (viewer === undefined) throw noGroup(); // left between the two reads
  return { input: await groupInputOf(deps, state, now), memberId: viewer.memberId };
}

/** A group as the scoring takes it: its season, zone and current members' records, at `now`. */
export async function groupInputOf(deps: Pick<AppDeps, 'days'>, state: GroupState, now: Date): Promise<GroupInput> {
  const people = await deps.days.recordsOf(
    state.id,
    state.members.map(({ memberId, displayName, joinedAt, sharing }) => ({
      memberId,
      displayName,
      joinedAt,
      shares: { checkIns: sharing.checkIns, dryDays: sharing.dryDays },
    })),
  );
  const { startsOn, endsOn, forfeit, sessionsTarget, dryDaysTarget } = state.season;
  return { season: { startsOn, endsOn, forfeit, sessionsTarget, dryDaysTarget }, zone: state.timeZone, now, people };
}

export function getToday(deps: Deps) {
  return async (_req: Request, res: Response): Promise<void> => {
    const { input, memberId } = await scoringOf(deps, personOf(res));
    const pint = await pintFollowUpOf(deps, memberId, localDateOf(input.now, input.zone));
    res.status(200).json({ ...todayOf(input, memberId), pint });
  };
}

export function getBoards(deps: Deps) {
  return async (_req: Request, res: Response): Promise<void> => {
    const { input, memberId } = await scoringOf(deps, personOf(res));
    res.status(200).json(boardsOf(input, memberId));
  };
}

export function getMyDays(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const range = daysQuery.safeParse(req.query);
    if (!range.success) throw invalidRequest();
    const person = personOf(res);
    const context = await contextOrRefuse(deps, person);
    const record = await deps.days.recordOf({
      memberId: context.memberId,
      displayName: person.displayName ?? '',
      joinedAt: context.joinedAt,
    });
    res.status(200).json({ days: daysOf(record, context.season, context.zone, deps.now(), range.data) });
  };
}
