// A private turn with a coach (signed in, behind the consent gate). docs/api.md, "Coaches".
//
// POST /v1/coaches/{coach}/turns   { text } → the stream of the coach's reply.
//
// In order: the coach and the body (400), the person's turns a day (429), one turn at a time (409),
// then Automatos. A refusal from Automatos before the stream is 503 automatos_busy or 502
// automatos_unavailable, and the turn is not counted. Once the stream has started its status stays
// 200: a failure is an `e:` line, then `end`. No group is needed, and no word is logged or kept.

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { coachSchema, type Coach } from '../chat/coaches.js';
import { openPrivateTurn, streamPrivateTurn, type TurnAsk } from '../chat/private-turn.js';
import { turnBody } from '../chat/schemas.js';
import { streamOut } from '../chat/stream-out.js';
import { failureOfAutomatos, leaseOrRefuse, refuseOverLimit } from '../chat/turn-guard.js';

type Deps = Pick<AppDeps, 'automatos' | 'chat' | 'coaches' | 'log' | 'now' | 'tuning'>;

function coachOf(req: Request): Coach {
  const parsed = coachSchema.safeParse(req.params.coach);
  if (!parsed.success) throw invalidRequest();
  return parsed.data;
}

export function postCoachTurn(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const coach = coachOf(req);
    const { text } = bodyOf(turnBody, req);
    const person = personOf(res);
    const at = deps.now();
    const token = await leaseOrRefuse(deps, person.id, 'turn', at);
    const ask: TurnAsk = { personId: person.id, coach, requestId: requestIdOf(res) };
    try {
      await refuseOverLimit(deps, person.id, at);
      let frames;
      try {
        frames = await openPrivateTurn(deps, ask, text);
      } catch (error) {
        throw failureOfAutomatos(error);
      }
      await deps.chat.coaches.countTurn(person.id, at);
      await streamPrivateTurn(deps, ask, frames, streamOut(res));
    } finally {
      await deps.chat.coaches.releaseLease(person.id, 'turn', token);
    }
  };
}
