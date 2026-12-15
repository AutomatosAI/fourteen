// The season's days (signed in, behind the consent gate). docs/api.md has the shapes and rules.
//
// PUT    /v1/me/targets          the person's sessions a week and whether they do dry days, kept
//                                with the Monday of this week in the group's zone.
// PUT    /v1/dry-days/{date}     the person's answer for an open day.
// POST   /v1/check-ins           a session; the day is worked out from startedAt in the group's zone.
// DELETE /v1/check-ins/{date}    takes back the person's check-in for an open day.
//
// Every one needs a current group (404 no_group). A check-in must have finished: one ending more
// than CHECK_IN_CLOCK_SKEW_MS after the server's clock is 409 session_not_finished, before the
// day rules. A day is checked in this order: in the current season (or the last day of the one
// before, the morning after, while the current one has not begun: scoring/streak.ts)
// and on or after the day the person joined (409 not_in_season), for a dry day whether the person
// is doing them that week (409 not_doing_dry), then open (409 day_closed). Nothing a person
// answers is logged: a line holds the event, the person, the group and what happened.
//
// A check-in writes the group's check_in event line (chat/events-store.ts); a health check-in that
// takes a manual one's place changes it (keeping its picture: photos/), and taking the check-in back
// removes it, its picture with it. A day's first check-in is pushed to the group after the answer
// (push/send.ts). After a check-in is written or taken back, the week's challenge lines are put right
// (challenges/week.ts).

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { dayClosed, invalidRequest, noGroup, notDoingDry, notInSeason, sessionNotFinished } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { Person } from '../people/store.js';
import type { DayContext } from '../days/store.js';
import { checkInBody, dateSchema, dryDayBody, targetsBody } from '../days/schemas.js';
import { dayRefusalOf, joinedOnOf, localDateOf, localNowOf, mondayOf, targetsIn, type DayRefusal } from '../scoring/index.js';
import { pushLater } from '../push/send.js';
import { syncChallengesLater } from '../challenges/week.js';

type Deps = Pick<AppDeps, 'days' | 'chat' | 'groups' | 'push' | 'log' | 'now' | 'later' | 'photos'>;

/** How far a session's end may be ahead of the server's clock (a phone's clock running fast). */
export const CHECK_IN_CLOCK_SKEW_MS = 5 * 60_000;
const MS_PER_MINUTE = 60_000;

/** A check-in is a finished session: one ending later than now plus the skew is refused. */
function refuseUnlessFinished(startedAt: Date, minutes: number, now: Date): void {
  if (startedAt.getTime() + minutes * MS_PER_MINUTE > now.getTime() + CHECK_IN_CLOCK_SKEW_MS) throw sessionNotFinished();
}

/** The person's current group's context at `at` (its current season then), or 404 no_group. */
export async function contextOrRefuse(deps: Pick<AppDeps, 'days' | 'now'>, person: Person, at = deps.now()): Promise<DayContext> {
  const context = await deps.days.contextOf(person.id, at);
  if (context === null) throw noGroup();
  return context;
}

export function dateParamOf(req: Request): string {
  const parsed = dateSchema.safeParse(req.params.date);
  if (!parsed.success) throw invalidRequest();
  return parsed.data;
}

function refusalOf(context: DayContext, date: string, now: Date): DayRefusal | null {
  const seasons = { season: context.season, previous: context.previous };
  return dayRefusalOf(seasons, joinedOnOf(context, context.zone), date, localNowOf(now, context.zone));
}

function refuseUnlessInSeason(context: DayContext, date: string, now: Date): void {
  const refusal = refusalOf(context, date, now);
  if (refusal === 'not_in_season') throw notInSeason();
}

/** The day rule GET /v1/today's checkInDays is worked out by (scoring/streak.ts openDaysOf). */
export function refuseUnlessOpen(context: DayContext, date: string, now: Date): void {
  const refusal = refusalOf(context, date, now);
  if (refusal === 'not_in_season') throw notInSeason();
  if (refusal === 'day_closed') throw dayClosed();
}

export function putTargets(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const targets = bodyOf(targetsBody, req);
    const person = personOf(res);
    const at = deps.now();
    const context = await contextOrRefuse(deps, person, at);
    await deps.days.setTargets(context.memberId, mondayOf(localDateOf(at, context.zone)), targets, at);
    deps.log.info('targets.set', { person: person.id, group: context.groupId, requestId: requestIdOf(res) });
    res.status(200).json(targets);
  };
}

export function putDryDay(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const date = dateParamOf(req);
    const { answer } = bodyOf(dryDayBody, req);
    const person = personOf(res);
    const at = deps.now();
    const context = await contextOrRefuse(deps, person, at);
    refuseUnlessInSeason(context, date, at);
    if (!targetsIn(context.targets, mondayOf(date)).dry) throw notDoingDry();
    refuseUnlessOpen(context, date, at);
    const kept = await deps.days.answerDry(context.memberId, date, answer, at);
    deps.log.info('dry_day.answered', { person: person.id, group: context.groupId, requestId: requestIdOf(res) });
    res.status(200).json({ date, answer: kept.answer, answeredAt: kept.answeredAt.toISOString() });
  };
}

export function postCheckIn(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(checkInBody, req);
    const person = personOf(res);
    const at = deps.now();
    const context = await contextOrRefuse(deps, person, at);
    const startedAt = new Date(body.startedAt);
    refuseUnlessFinished(startedAt, body.minutes, at);
    const date = localDateOf(startedAt, context.zone);
    refuseUnlessOpen(context, date, at);
    const { outcome, checkIn } = await deps.days.recordCheckIn(context.memberId, { ...body, date, startedAt }, at);
    // Written for every outcome, so a retry after a failure here puts the line right.
    const photo = await deps.photos.store.checkInPhoto(context.memberId, date);
    const line = { type: checkIn.type, minutes: checkIn.minutes, source: checkIn.source, ...(photo === null ? {} : { photo }) };
    const lineId = await deps.chat.events.checkInLine(context.groupId, context.memberId, date, line, at);
    deps.log.info('check_in.recorded', {
      person: person.id,
      group: context.groupId,
      kind: outcome,
      requestId: requestIdOf(res),
    });
    res.status(outcome === 'created' ? 201 : 200).json({
      checkIn: { ...checkIn, startedAt: checkIn.startedAt.toISOString() },
    });
    // A day's first check-in is pushed to the group; a change to it is not.
    if (outcome === 'created' && lineId !== null) {
      pushLater(deps, { kind: 'check_in', groupId: context.groupId, by: person.id, type: checkIn.type, minutes: checkIn.minutes, itemId: lineId });
    }
    syncChallengesLater(deps, context.groupId);
  };
}

export function deleteCheckIn(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const date = dateParamOf(req);
    const person = personOf(res);
    const at = deps.now();
    const context = await contextOrRefuse(deps, person, at);
    refuseUnlessOpen(context, date, at);
    await deps.days.deleteCheckIn(context.memberId, date);
    await deps.chat.events.removeCheckInLine(context.memberId, date, at);
    deps.log.info('check_in.deleted', { person: person.id, group: context.groupId, requestId: requestIdOf(res) });
    res.status(204).end();
    syncChallengesLater(deps, context.groupId);
  };
}
