// A room, live (signed in, behind the consent gate). docs/api.md, "GET /v1/together/{id}/live".
//
// GET /v1/together/{id}/live   text/event-stream: `changed`, and `: keep`.
//
// It opens for whoever GET /v1/together/current would answer the room to, in it or able to join it, and for
// nobody else: one check decides both (together/room.ts `readsRoom`), else 404 not_found. Once open, the stream is the rooms' hub's (live/rooms-hub.ts): it says only that what this
// person would read has changed, never what or who, and the app then reads GET /v1/together/current. The
// phone going away closes it.

import type { Request, RequestHandler, Response } from 'express';
import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest, notFound, notReady } from '../http/failure.js';
import { sinkOf, streamStarted } from '../live/sse.js';
import { personIn, printOf } from '../together/room.js';
import { readRoomFor } from '../together/view.js';

type Deps = Pick<AppDeps, 'chat' | 'groups' | 'live' | 'now' | 'safety'>;

/** The id in the path: 400 when it is not a UUID. */
export function roomIdIn(req: Request): string {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) throw invalidRequest();
  return id.data.toLowerCase();
}

export function getTogetherLive(deps: Deps): RequestHandler {
  return async (req: Request, res: Response): Promise<void> => {
    const id = roomIdIn(req);
    const person = personOf(res);
    // the phone may go while the room is being read: then no stream is opened for it
    const phone: { gone: boolean; close: () => void } = { gone: false, close: () => undefined };
    res.once('close', () => {
      phone.gone = true;
      phone.close();
    });
    const at = deps.now();
    const seen = await readRoomFor(deps, person.id, id, at);
    if (seen === null) throw notFound();
    if (deps.live === undefined) throw notReady();
    if (phone.gone) return;
    const { room, viewer } = seen;
    streamStarted(res);
    const who = { personId: person.id, groupId: room.groupId, roomId: room.id, inIt: personIn(room, viewer.memberId) !== null, print: printOf(room, viewer, at) };
    phone.close = deps.live.rooms.open(who, sinkOf(res));
  };
}
