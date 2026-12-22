// A group's dinners (PRD-009 US-904; docs/api.md, "A group's dinners"), signed in and behind the
// consent gate. What each takes and answers is dinners/shared-schemas.ts; who may do what is decided
// with the write (dinners/group-store.ts). The person's own week is dinners.ts, and nothing here
// changes it. No title or word is logged.
//
// PUT    /v1/groups/current/dinners/{week}                 shares the person's own kept week
// GET    /v1/groups/current/dinners/{week}                 the group's dinners and its one list
// DELETE /v1/groups/current/dinners/{week}                 takes them from the group
// POST   /v1/groups/current/dinners/{week}/list            adds a thing to the list
// PUT    /v1/groups/current/dinners/{week}/list/{itemId}   ticks a thing, or takes the tick off
// DELETE /v1/groups/current/dinners/{week}/list/{itemId}   takes a thing off the list
//
// Sharing, adding and ticking need the wording 2027-06 (403 shared_consent_required); reading, taking
// off and taking back never do. A block between the caller and the one who shared makes the week 404
// not_found on every route but the PUT that shares.

import type { Request, RequestHandler, Response } from 'express';
import { z } from 'zod';

import { rosterFor, type Roster } from '../chat/items.js';
import { refuseWithoutSharedConsent } from '../consent/shared.js';
import type { AppDeps } from '../deps.js';
import { groupDinnersViewOf, listItemOf, type Apart } from '../dinners/group-lines.js';
import type { Absent, Reading, Seat, SharedDinners } from '../dinners/group-store.js';
import { addBody, shareBody, tickBody } from '../dinners/shared-schemas.js';
import { isThisWeekOrNext, mondaySchema } from '../dinners/week.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import {
  alreadyShared,
  dinnersNotYours,
  invalidRequest,
  listFull,
  listItemNotFound,
  listItemNotYours,
  notFound,
} from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { Person } from '../people/store.js';
import { membershipOrRefuse } from './groups.js';
import type { V1Route } from './v1.js';
import { groupAskOf } from './which-group.js';

type Deps = Pick<AppDeps, 'chat' | 'coaches' | 'consents' | 'groups' | 'log' | 'now' | 'safety'>;

const WEEK = '/v1/groups/current/dinners/:week';

type Caller = Readonly<{ person: Person; seat: Seat; apart: Apart }>;

function paramOf(req: Request, name: 'week' | 'itemId', schema: z.ZodType<string>): string {
  const parsed = schema.safeParse(req.params[name]);
  if (!parsed.success) throw invalidRequest();
  return parsed.data;
}

const itemIdOf = (req: Request): string => paramOf(req, 'itemId', z.uuid()).toLowerCase();

/** The caller, their membership of the group the request means, and who is apart from them in it. */
async function callerOf(deps: Deps, req: Request, res: Response): Promise<Caller> {
  const week = paramOf(req, 'week', mondaySchema);
  const person = personOf(res);
  const { groupId, memberId } = await membershipOrRefuse(deps, person, groupAskOf(req));
  const apart = await deps.safety.blocks.apartIn(person.id, groupId);
  return { person, seat: { groupId, memberId, week }, apart };
}

const readingOf = (caller: Caller): Reading => ({ ...caller.seat, apart: caller.apart });

async function rosterOf(deps: Deps, caller: Caller): Promise<Roster> {
  return rosterFor(await deps.chat.rooms.rosterOf(caller.seat.groupId), caller.person.id, deps.coaches);
}

/** The week's dinners as the caller may read them, or 404 not_found. */
async function dinnersFor(deps: Deps, caller: Caller): Promise<SharedDinners> {
  const shared = await deps.chat.dinners.group.read(caller.seat.groupId, caller.seat.week);
  if (shared === null || caller.apart.has(shared.sharerId)) throw notFound();
  return shared;
}

const isAbsent = (result: unknown): result is Absent => result === 'none' || result === 'apart';

async function answerDinners(deps: Deps, caller: Caller, res: Response): Promise<void> {
  const shared = await dinnersFor(deps, caller);
  res.status(200).json(groupDinnersViewOf(shared, await rosterOf(deps, caller), caller.apart));
}

function logged(deps: Deps, caller: Caller, res: Response, event: 'dinners.kept' | 'dinners.deleted'): void {
  deps.log.info(event, { person: caller.person.id, group: caller.seat.groupId, requestId: requestIdOf(res) });
}

/** This week or the next on the group's own clock, else 400. */
async function refuseOtherWeeks(deps: Deps, seat: Seat): Promise<void> {
  const { today } = await deps.groups.stateOf(seat.groupId, deps.now());
  if (!isThisWeekOrNext(seat.week, today)) throw invalidRequest();
}

function putShare(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const caller = await callerOf(deps, req, res);
    await refuseOtherWeeks(deps, caller.seat);
    const { replace } = bodyOf(shareBody, req);
    await refuseWithoutSharedConsent(deps, caller.person.id);
    const own = await deps.chat.dinners.weekOf(caller.person.id, caller.seat.week);
    if (own === null) throw notFound();
    const done = await deps.chat.dinners.group.share({ ...caller.seat, content: own.content, by: own.by, replace, at: deps.now() });
    if (done === 'already_shared') throw alreadyShared();
    if (done === 'not_yours') throw dinnersNotYours();
    logged(deps, caller, res, 'dinners.kept');
    await answerDinners(deps, caller, res);
  };
}

function getShared(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => answerDinners(deps, await callerOf(deps, req, res), res);
}

function deleteShared(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const caller = await callerOf(deps, req, res);
    const done = await deps.chat.dinners.group.takeBack({ ...readingOf(caller), at: deps.now() });
    if (done === 'apart') throw notFound();
    if (done === 'not_yours') throw dinnersNotYours();
    if (done === 'done') logged(deps, caller, res, 'dinners.deleted');
    res.status(204).end();
  };
}

function postItem(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const caller = await callerOf(deps, req, res);
    const added = bodyOf(addBody, req);
    await refuseWithoutSharedConsent(deps, caller.person.id);
    const result = await deps.chat.dinners.group.add({ ...readingOf(caller), added });
    if (isAbsent(result)) throw notFound();
    if (result === 'full') throw listFull();
    res.status(201).json({ item: listItemOf(result.line, await rosterOf(deps, caller), caller.apart) });
  };
}

/** When the tick was made, by the phone: a clock ahead counts as now, and one set before 1970 as
 * 1970 (the database takes no year 0). */
const tickedAt = (at: string, now: Date): Date => new Date(Math.max(0, Math.min(Date.parse(at), now.getTime())));

function putTick(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const itemId = itemIdOf(req);
    const caller = await callerOf(deps, req, res);
    const { ticked, at } = bodyOf(tickBody, req);
    await refuseWithoutSharedConsent(deps, caller.person.id);
    const ask = { ...readingOf(caller), itemId, ticked, at: tickedAt(at, deps.now()) };
    const result = await deps.chat.dinners.group.tick(ask);
    if (isAbsent(result)) throw notFound();
    if (result === 'no_item') throw listItemNotFound();
    res.status(200).json({ item: listItemOf(result.line, await rosterOf(deps, caller), caller.apart) });
  };
}

function deleteItem(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const itemId = itemIdOf(req);
    const caller = await callerOf(deps, req, res);
    const done = await deps.chat.dinners.group.takeOff({ ...readingOf(caller), itemId });
    if (done === 'apart') throw notFound();
    if (done === 'not_yours') throw listItemNotYours();
    res.status(204).end();
  };
}

/** The routes; `writes` is the write limit (v1.ts). A tick is not behind it: a phone back from a shop
 * with no signal sends a list's worth at once, held by the limit on every route. */
export function groupDinnerRoutes(deps: AppDeps, writes: readonly RequestHandler[]): readonly V1Route[] {
  return [
    { method: 'PUT', path: WEEK, gated: true, before: writes, handler: putShare(deps) },
    { method: 'GET', path: WEEK, gated: true, handler: getShared(deps) },
    { method: 'DELETE', path: WEEK, gated: true, before: writes, handler: deleteShared(deps) },
    { method: 'POST', path: `${WEEK}/list`, gated: true, before: writes, handler: postItem(deps) },
    { method: 'PUT', path: `${WEEK}/list/:itemId`, gated: true, handler: putTick(deps) },
    { method: 'DELETE', path: `${WEEK}/list/:itemId`, gated: true, before: writes, handler: deleteItem(deps) },
  ];
}
