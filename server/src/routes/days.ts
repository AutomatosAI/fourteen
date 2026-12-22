// The season's days (signed in, behind the consent gate). docs/api.md has the shapes and rules.
//
// PUT    /v1/me/targets          the person's sessions a week and whether they do dry days, kept
//                                with the Monday of this week in the group's zone.
// PUT    /v1/dry-days/{date}     the person's answer for an open day.
// POST   /v1/check-ins           a session; the day is worked out from startedAt in the group's zone.
// DELETE /v1/check-ins/{date}    takes back the person's check-in for an open day.
//
// Each is kept in every group of the person's that takes it, in one transaction, each group judging
// the day on its own clock and season (docs/api.md, "More than one group"; routes/fan-out.ts): the
// answer is the named group's (the one joined first with none named) when it took it, else the first
// that did, and a refusal only when none took it, the named group's own. Every one needs a current
// group (404 no_group). A check-in must have finished: one ending more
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
//
// A check-in read from Health Connect is kept with its origin, which no app is answered with: the
// Android app names it, and a health check-in from an Android phone that names none is taken as one
// (an app before this), so it never reaches a coach (scoring/health-connect.ts).

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { fromAndroid } from '../http/android.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { dayClosed, invalidRequest, noGroup, notDoingDry, notInSeason, sessionNotFinished, type Failure } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { Person } from '../people/store.js';
import type { DayContext } from '../days/store.js';
import type { CheckInWritten, TakeBack } from '../days/every-group.js';
import { checkInBody, dateSchema, dryDayBody, targetsBody } from '../days/schemas.js';
import {
  CHECK_IN_ORIGIN,
  dayRefusalOf,
  joinedOnOf,
  localDateOf,
  localNowOf,
  mondayOf,
  targetsIn,
  type CheckIn,
  type CheckInOrigin,
  type DayRefusal,
} from '../scoring/index.js';
import { pushOnceLater } from '../push/send.js';
import { syncChallengesLater } from '../challenges/week.js';
import { fanOutOf } from './fan-out.js';
import { asRead, chosenOf, groupAskOf, type GroupAsk } from './which-group.js';
import { markLater } from '../usage/mark.js';

type Deps = Pick<AppDeps, 'days' | 'chat' | 'groups' | 'push' | 'log' | 'now' | 'later' | 'photos' | 'usage'>;

/** How far a session's end may be ahead of the server's clock (a phone's clock running fast). */
export const CHECK_IN_CLOCK_SKEW_MS = 5 * 60_000;
const MS_PER_MINUTE = 60_000;

/** A check-in is a finished session: one ending later than now plus the skew is refused. */
function refuseUnlessFinished(startedAt: Date, minutes: number, now: Date): void {
  if (startedAt.getTime() + minutes * MS_PER_MINUTE > now.getTime() + CHECK_IN_CLOCK_SKEW_MS) throw sessionNotFinished();
}

/** The person's group the ask means, its context at `at` (its current season then): 404 no_group, or
 * 400 group_needed for a write unnamed by a person in several. */
export async function contextOrRefuse(
  deps: Pick<AppDeps, 'days' | 'now'>,
  person: Person,
  ask: GroupAsk,
  at = deps.now(),
): Promise<DayContext> {
  return chosenOf(await deps.days.contextsOf(person.id, at), ask);
}

/** Every one of the person's groups' contexts at `at`, joined first, first. */
async function contextsOf(deps: Pick<AppDeps, 'days'>, person: Person, at: Date): Promise<DayContext[]> {
  return deps.days.contextsOf(person.id, at);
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

/** The day rule as a refusal, or null when the day is open. */
function openRefusalOf(context: DayContext, date: string, now: Date): Failure | null {
  const refusal = refusalOf(context, date, now);
  if (refusal === 'not_in_season') return notInSeason();
  if (refusal === 'day_closed') return dayClosed();
  return null;
}

/** The day rule GET /v1/today's checkInDays is worked out by (scoring/streak.ts openDaysOf). */
export function refuseUnlessOpen(context: DayContext, date: string, now: Date): void {
  const refusal = openRefusalOf(context, date, now);
  if (refusal !== null) throw refusal;
}

/** A dry answer's rules in their order: in the season, doing dry days that week, then open. */
function dryRefusalOf(context: DayContext, date: string, now: Date): Failure | null {
  if (refusalOf(context, date, now) === 'not_in_season') return notInSeason();
  if (!targetsIn(context.targets, mondayOf(date)).dry) return notDoingDry();
  return openRefusalOf(context, date, now);
}

const groupIdsOf = (takers: readonly DayContext[]): string[] => takers.map((context) => context.groupId);

export function putTargets(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const targets = bodyOf(targetsBody, req);
    const person = personOf(res);
    const at = deps.now();
    const { takers, answering } = fanOutOf(await contextsOf(deps, person, at), groupAskOf(req), () => null);
    const every = takers.map((context) => ({ ...context, fromMonday: mondayOf(localDateOf(at, context.zone)) }));
    await deps.days.setTargetsEvery(every, targets, at);
    deps.log.info('targets.set', { person: person.id, group: answering.groupId, count: takers.length, requestId: requestIdOf(res) });
    res.status(200).json(targets);
  };
}

export function putDryDay(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const date = dateParamOf(req);
    const { answer } = bodyOf(dryDayBody, req);
    const person = personOf(res);
    const at = deps.now();
    const judge = (context: DayContext): Failure | null => dryRefusalOf(context, date, at);
    const { takers, answering } = fanOutOf(await contextsOf(deps, person, at), groupAskOf(req), judge);
    await deps.days.answerDryEvery(takers.map((context) => ({ ...context, date })), answer, at);
    deps.log.info('dry_day.answered', { person: person.id, group: answering.groupId, count: takers.length, requestId: requestIdOf(res) });
    res.status(200).json({ date, answer, answeredAt: at.toISOString() });
    markLater(deps, { personId: person.id, mark: 'answeredDry', at, groupIds: groupIdsOf(takers) });
  };
}

/** A day's first check-in in a group is pushed to it (once a person, however many groups they share);
 * a change to it is not. Each group's challenge lines are put right after. */
function afterCheckIn(deps: Deps, person: Person, takers: readonly DayContext[], written: readonly (CheckInWritten | null)[]): void {
  const events = takers.flatMap((context, index) => {
    const one = written[index];
    if (one === null || one === undefined || one.outcome !== 'created' || one.lineId === null) return [];
    const { type, minutes } = one.checkIn;
    return [{ kind: 'check_in' as const, groupId: context.groupId, by: person.id, type, minutes, itemId: one.lineId }];
  });
  pushOnceLater(deps, events);
  for (const context of takers) syncChallengesLater(deps, context.groupId);
}

/** Where a health check-in was read from, when that was Health Connect. */
function originOf(req: Request, body: Readonly<{ source: CheckIn['source']; origin?: CheckInOrigin }>): Pick<CheckIn, 'origin'> {
  return body.source === 'health' && (body.origin !== undefined || fromAndroid(req)) ? { origin: CHECK_IN_ORIGIN } : {};
}

/** A check-in as the app is answered: its day, start, minutes, type and source, and nothing more. */
const checkInView = ({ date, startedAt, minutes, type, source }: CheckIn) => ({ date, startedAt: startedAt.toISOString(), minutes, type, source });

export function postCheckIn(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(checkInBody, req);
    const person = personOf(res);
    const at = deps.now();
    const ask = groupAskOf(req);
    const contexts = await contextsOf(deps, person, at);
    chosenOf(contexts, asRead(ask)); // 404 no_group before the session is judged
    const startedAt = new Date(body.startedAt);
    refuseUnlessFinished(startedAt, body.minutes, at);
    const dayIn = (context: DayContext): string => localDateOf(startedAt, context.zone);
    const { takers, answering } = fanOutOf(contexts, ask, (context) => openRefusalOf(context, dayIn(context), at));
    const targets = takers.map((context) => ({ ...context, date: dayIn(context) }));
    const written = await deps.days.checkInEvery(targets, { ...body, ...originOf(req, body), startedAt }, at);
    const answer = written[takers.indexOf(answering)] ?? written.find((one) => one !== null) ?? null;
    if (answer === null) throw noGroup();
    const fields = { person: person.id, group: answering.groupId, count: takers.length, kind: answer.outcome };
    deps.log.info('check_in.recorded', { ...fields, requestId: requestIdOf(res) });
    res.status(answer.outcome === 'created' ? 201 : 200).json({
      checkIn: checkInView(answer.checkIn),
    });
    afterCheckIn(deps, person, takers, written);
    // One read from Apple Health or Health Connect is never counted (docs/api.md, "The weekly counts").
    if (body.source === 'manual') markLater(deps, { personId: person.id, mark: 'checkedIn', at, groupIds: groupIdsOf(takers) });
  };
}

/**
 * What a taking back takes, in each group: the session the named group's check-in on the date holds
 * (on its own day in each other group, where that day is open), or, with none there, the date's
 * check-in wherever the date is open.
 */
async function takeBacksOf(deps: Deps, person: Person, ask: GroupAsk, date: string, at: Date): Promise<TakeBack[]> {
  const contexts = await contextsOf(deps, person, at);
  const named = chosenOf(contexts, asRead(ask));
  const session = openRefusalOf(named, date, at) === null ? await deps.days.checkInOn(named.memberId, date) : null;
  const dayIn = (context: DayContext): string => (session === null ? date : localDateOf(session.startedAt, context.zone));
  const { takers } = fanOutOf(contexts, ask, (context) => openRefusalOf(context, dayIn(context), at));
  return takers.map((context) => ({ ...context, date: dayIn(context), startedAt: session?.startedAt ?? null }));
}

export function deleteCheckIn(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const date = dateParamOf(req);
    const person = personOf(res);
    const at = deps.now();
    const takeBacks = await takeBacksOf(deps, person, groupAskOf(req), date, at);
    await deps.days.deleteCheckInEvery(takeBacks, at);
    deps.log.info('check_in.deleted', { person: person.id, group: takeBacks[0]?.groupId, count: takeBacks.length, requestId: requestIdOf(res) });
    res.status(204).end();
    for (const target of takeBacks) syncChallengesLater(deps, target.groupId);
  };
}
