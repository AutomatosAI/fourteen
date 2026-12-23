// Train together (PRD-009 US-903; docs/api.md, "Train together"), signed in and behind the consent
// gate. What each takes and answers is together/schemas.ts; what a room is, together/room.ts.
//
// POST /v1/together                 opens a room in a group with a workout the server reads itself
// GET  /v1/together/current         the room the person is in, or could join, in a group
// POST /v1/together/{id}/join       in it, and seen in it from then on
// POST /v1/together/{id}/start      everyone's start, by the one who opened it
// POST /v1/together/{id}/progress   the move a person is on; its own limit, one a second
// POST /v1/together/{id}/leave      out of it
// GET  /v1/together/{id}/live       text/event-stream: that something changed (routes/together-live.ts)
//
// Every one checks in one order: the body's and the id's shape, the consent (2027-06 to open and to join),
// the membership, the block, then the room. A room that is not there, is over, is another group's or was
// opened by someone either of the two blocked is one answer, 404 not_found; and the write reads the room, and
// who is in it, again under its lock (a block made in that moment counts from the next call). Opening
// pushes `together` to the others (push/rules.ts says to whom); no other route here pushes. No name, title
// or word is logged.

import type { Request, RequestHandler, Response } from 'express';
import { z } from 'zod';

import { refuseWithoutSharedConsent } from '../consent/shared.js';
import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { alreadyOpen, invalidRequest, notFound, roomNotYours, tooLate, workoutNotFound } from '../http/failure.js';
import { personLimit } from '../http/person-limit.js';
import type { Person } from '../people/store.js';
import type { PushEvent } from '../push/rules.js';
import { pushLater } from '../push/send.js';
import { openBody, progressBody, PROGRESS_EVERY_MS } from '../together/schemas.js';
import type { RoomAct, RoomWorkout } from '../together/store.js';
import { answerOf, currentFor, openRoomFor } from '../together/view.js';
import { workoutFor } from '../together/workout.js';
import { getTogetherLive, roomIdIn } from './together-live.js';
import type { V1Route } from './v1.js';
import { groupAskOf, membershipFor } from './which-group.js';

const NoBody = z.union([z.undefined(), z.strictObject({})]);

/** The person acting on the room the id names, or 404. */
async function actOn(deps: AppDeps, person: Person, id: string, at: Date): Promise<RoomAct> {
  const found = await openRoomFor(deps, person.id, id, at);
  if (found === null) throw notFound();
  return { roomId: found.room.id, groupId: found.room.groupId, viewer: found.viewer, at };
}

/** Answers the whole room as it is once the write is in: 404 when it has gone meanwhile. */
async function answerRoom(deps: AppDeps, person: Person, id: string, status: number, res: Response): Promise<void> {
  const at = deps.now();
  const seen = await openRoomFor(deps, person.id, id, at);
  const together = seen === null ? null : await answerOf(deps, seen, at);
  if (together === null) throw notFound();
  res.status(status).json({ together });
}

/** The push that a room is opened: a library workout by its title, and any other with no words of it,
 * and to nobody apart from whose it is. */
async function openedPush(deps: AppDeps, groupId: string, by: Person, { content, wordsBy }: RoomWorkout): Promise<PushEvent> {
  const about = { kind: 'together', groupId, by: by.id } as const;
  if (wordsBy === null) return { ...about, title: content.title, hiddenFrom: new Set() };
  return { ...about, title: null, hiddenFrom: await deps.safety.blocks.apartIn(wordsBy.personId, groupId) };
}

function postTogether(deps: AppDeps): RequestHandler {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    const { workout: source } = bodyOf(openBody, req);
    const person = personOf(res);
    await refuseWithoutSharedConsent(deps, person.id);
    const { groupId, memberId } = await membershipFor(deps, person.id, ask);
    const workout = await workoutFor(deps, { person, groupId, memberId }, source);
    if (workout === null) throw workoutNotFound();
    const opened = await deps.chat.together.open({ personId: person.id, memberId, groupId, workout, at: deps.now() });
    if (opened.kind === 'already_open') throw alreadyOpen();
    pushLater(deps, await openedPush(deps, groupId, person, workout));
    await answerRoom(deps, person, opened.roomId, 201, res);
  };
}

function getTogetherNow(deps: AppDeps): RequestHandler {
  return async (req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    const membership = await membershipFor(deps, person.id, groupAskOf(req));
    res.status(200).json({ together: await currentFor(deps, person.id, membership, deps.now()) });
  };
}

function postTogetherJoin(deps: AppDeps): RequestHandler {
  return async (req: Request, res: Response): Promise<void> => {
    const id = roomIdIn(req);
    bodyOf(NoBody, req);
    const person = personOf(res);
    await refuseWithoutSharedConsent(deps, person.id);
    const joined = await deps.chat.together.join({ ...(await actOn(deps, person, id, deps.now())), personId: person.id });
    if (joined === 'not_found') throw notFound();
    if (joined === 'too_late') throw tooLate();
    if (joined === 'already_open') throw alreadyOpen();
    await answerRoom(deps, person, id, 200, res);
  };
}

function postTogetherStart(deps: AppDeps): RequestHandler {
  return async (req: Request, res: Response): Promise<void> => {
    const id = roomIdIn(req);
    bodyOf(NoBody, req);
    const started = await deps.chat.together.start(await actOn(deps, personOf(res), id, deps.now()));
    if (started === 'not_found') throw notFound();
    if (started === 'not_yours') throw roomNotYours();
    res.status(204).end();
  };
}

function postTogetherProgress(deps: AppDeps): RequestHandler {
  return async (req: Request, res: Response): Promise<void> => {
    const id = roomIdIn(req);
    const progress = bodyOf(progressBody, req);
    const moved = await deps.chat.together.progress({ ...(await actOn(deps, personOf(res), id, deps.now())), progress });
    if (moved === 'not_found') throw notFound();
    if (moved === 'past_the_end') throw invalidRequest();
    res.status(204).end();
  };
}

function postTogetherLeave(deps: AppDeps): RequestHandler {
  return async (req: Request, res: Response): Promise<void> => {
    const id = roomIdIn(req);
    bodyOf(NoBody, req);
    if ((await deps.chat.together.leave(await actOn(deps, personOf(res), id, deps.now()))) === 'not_found') throw notFound();
    res.status(204).end();
  };
}

/** One a person in each PROGRESS_EVERY_MS: 429 limit_reached with Retry-After past it. */
const progressLimit = (deps: AppDeps): RequestHandler =>
  personLimit({ burst: 1, refillMs: PROGRESS_EVERY_MS, now: () => deps.now().getTime(), log: deps.log });

/** The routes; `writes` is the write limit (v1.ts), which progress is not behind. */
export function togetherRoutes(deps: AppDeps, writes: readonly RequestHandler[]): readonly V1Route[] {
  return [
    { method: 'POST', path: '/v1/together', gated: true, before: writes, handler: postTogether(deps) },
    { method: 'GET', path: '/v1/together/current', gated: true, handler: getTogetherNow(deps) },
    { method: 'POST', path: '/v1/together/:id/join', gated: true, before: writes, handler: postTogetherJoin(deps) },
    { method: 'POST', path: '/v1/together/:id/start', gated: true, before: writes, handler: postTogetherStart(deps) },
    { method: 'POST', path: '/v1/together/:id/progress', gated: true, before: [progressLimit(deps)], handler: postTogetherProgress(deps) },
    { method: 'POST', path: '/v1/together/:id/leave', gated: true, before: writes, handler: postTogetherLeave(deps) },
    { method: 'GET', path: '/v1/together/:id/live', gated: true, handler: getTogetherLive(deps) },
  ];
}
