// The chat, live (signed in, behind the consent gate, in a group). docs/api.md,
// "GET /v1/groups/current/chat/live".
//
// GET /v1/groups/current/chat/live   text/event-stream: `changed` and `answering`, and `: keep`.
//
// The group is the one the other chat routes read (?group=, routes/which-group.ts): 404 no_group
// outside one.
// Once open, the stream is the hub's (live/hub.ts): it says only that something changed, or which
// coach is answering, never what; the app reads the timeline as before, so who sees what is still
// decided by the timeline's read alone. The phone going away closes it.

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { personOf } from '../http/consent-gate.js';
import { notReady } from '../http/failure.js';
import type { Sink } from '../live/index.js';
import { groupAskOf, membershipFor } from './which-group.js';

type Deps = Pick<AppDeps, 'groups' | 'live'>;

function sinkOf(res: Response): Sink {
  return Object.freeze({
    write: (text: string) => {
      if (!res.writableEnded && !res.destroyed) res.write(text);
    },
    end: () => {
      if (!res.writableEnded) res.end();
    },
  });
}

export function getChatLive(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    // the phone may go while the group is being read: then no stream is opened for it
    const phone: { gone: boolean; close: () => void } = { gone: false, close: () => undefined };
    res.once('close', () => {
      phone.gone = true;
      phone.close();
    });
    const membership = await membershipFor(deps, person.id, groupAskOf(req));
    if (deps.live === undefined) throw notReady();
    if (phone.gone) return;
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    phone.close = deps.live.hub.open({ personId: person.id, groupId: membership.groupId }, sinkOf(res));
  };
}
