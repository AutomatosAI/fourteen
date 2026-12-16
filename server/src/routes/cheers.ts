// Cheers (signed in, behind the consent gate, in a group). docs/api.md, "Cheers".
//
// PUT    /v1/groups/current/chat/events/{id}/cheer   cheers a line about a friend → 204.
// DELETE /v1/groups/current/chat/events/{id}/cheer   takes the cheer back → 204.
//
// A line takes cheers when it is a check-in, a challenge done by a member, a plan or a book line
// (cheers/view.ts). A line the caller cannot see (chat/visible.ts), of a person the caller blocked or
// who blocked them, or that takes no cheers, is 404 not_found; one's own line is 400
// invalid_request. A member's first cheer of a line is pushed to the one whose line it is, once ever
// (a cheer taken back and given again pushes nothing: cheers/store.ts), and push/rules.ts holds it
// to at most one `cheer` push in any hour, behind mute, quiet hours, blocks and the day's cap. A change moves the
// line to a new seq, so the next poll shows it with its count. The log holds the person and the
// group only.

import type { Request, Response } from 'express';
import { z } from 'zod';

import type { EventLine } from '../chat/events-store.js';
import type { Reader } from '../chat/timeline.js';
import { hidesLine } from '../chat/visible.js';
import { takesCheers } from '../cheers/view.js';
import type { AppDeps } from '../deps.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest, notFound } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { pushLater } from '../push/send.js';
import { inGroupOrRefuse, type InGroup } from './chat.js';
import { groupAskOf } from './which-group.js';

type Deps = Pick<AppDeps, 'chat' | 'coaches' | 'groups' | 'now' | 'safety' | 'push' | 'log' | 'later'>;

type Cheered = InGroup & Readonly<{ line: EventLine & { memberId: string } }>;

/** The line the caller may cheer: 404 not_found, or 400 invalid_request for their own. */
async function cheerableOrRefuse(deps: Deps, req: Request, res: Response): Promise<Cheered> {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) throw notFound();
  const group = await inGroupOrRefuse(deps, personOf(res), groupAskOf(req));
  const line = await deps.chat.events.lineById(group.reader.groupId, id.data);
  if (line === null || !seesToCheer(group.reader, line)) throw notFound();
  const memberId = line.memberId;
  if (memberId === null) throw notFound();
  if (group.reader.roster.member(memberId).you) throw invalidRequest();
  return { ...group, line: { ...line, memberId } };
}

function seesToCheer(reader: Reader, line: EventLine): boolean {
  if (!takesCheers(line.type, line.memberId) || hidesLine(reader.view, line)) return false;
  return line.memberId === null || !reader.view.apart.has(line.memberId);
}

export function putCheer(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { reader, state, memberId, line } = await cheerableOrRefuse(deps, req, res);
    const cheered = await deps.chat.cheers.cheer(reader.groupId, line.id, memberId, deps.now());
    if (cheered !== 'none') {
      deps.log.info('cheer.set', { person: reader.personId, group: reader.groupId, requestId: requestIdOf(res) });
      const to = state.members.find((member) => member.memberId === line.memberId)?.personId;
      // Pushed once a cheerer and line, ever: a cheer taken back and given again pushes nothing.
      if (to !== undefined && cheered === 'first') {
        pushLater(deps, { kind: 'cheer', groupId: reader.groupId, by: reader.personId, to, itemId: line.id });
      }
    }
    res.status(204).end();
  };
}

export function deleteCheer(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { reader, memberId, line } = await cheerableOrRefuse(deps, req, res);
    if (await deps.chat.cheers.uncheer(reader.groupId, line.id, memberId)) {
      deps.log.info('cheer.removed', { person: reader.personId, group: reader.groupId, requestId: requestIdOf(res) });
    }
    res.status(204).end();
  };
}
