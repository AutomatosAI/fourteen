// The pint button (signed in, behind the consent gate, in a group). docs/api.md, "The pint button".
//
// POST   /v1/pint             { tell: "auto" | "group" } → the stream of Auto's reply.
// DELETE /v1/pint/follow-up   acknowledges the next morning's follow-up.
//
// A press is always kept, before anything else can fail. It is never refused for the turns-a-day
// limit, and does not count towards it. With "group", a pint line is written in the group's
// timeline, at most once a member in 30 minutes, and pushed to the group. Then Auto answers in the person's private thread
// with Auto, to a fixed line the server sends as the person's (words.ts PINT_TURN_MESSAGE), unless:
// - the member pressed more than PINT_PRESSES_AN_HOUR times in the last hour: an `e:` line
//   (limit_reached), then `end`;
// - another of the person's turns is running: an `e:` line (turn_in_progress), then `end`.
// Trouble in Automatos is an `e:` line inside the 200, as in any stream.

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { requestIdOf } from '../http/request-id.js';
import { localDateOf } from '../scoring/index.js';
import { AutomatosError } from '../automatos/index.js';
import { logAutomatosFailure, openPrivateTurn, streamPrivateTurn, type TurnAsk } from '../chat/private-turn.js';
import { pintBody } from '../chat/schemas.js';
import { streamOut, type StreamOut } from '../chat/stream-out.js';
import { takeLease } from '../chat/turn-guard.js';
import { PINT_TURN_MESSAGE } from '../chat/words.js';
import { addDays } from '../scoring/calendar.js';
import { pushLater } from '../push/send.js';
import { contextOrRefuse } from './days.js';

type Deps = Pick<AppDeps, 'automatos' | 'chat' | 'coaches' | 'days' | 'groups' | 'push' | 'log' | 'now' | 'tuning' | 'later'>;

/** Auto answers at most this many presses a member in an hour; past it a press is still kept. */
export const PINT_PRESSES_AN_HOUR = 6;
const HOUR_MS = 3_600_000;
/** The end of a stream with no reply from Auto. */
const NO_REPLY = Object.freeze({ replyId: null });

async function answerWithAuto(deps: Deps, ask: TurnAsk, out: StreamOut): Promise<void> {
  const token = await takeLease(deps, ask.personId, 'turn', deps.now());
  if (token === null) {
    out.error('turn_in_progress');
    out.end(NO_REPLY);
    return;
  }
  try {
    let frames;
    try {
      frames = await openPrivateTurn(deps, ask, PINT_TURN_MESSAGE);
    } catch (error) {
      if (!(error instanceof AutomatosError)) throw error;
      logAutomatosFailure(deps, 'pint-turn', error, ask.requestId);
      out.error('automatos_unavailable');
      out.end(NO_REPLY);
      return;
    }
    await streamPrivateTurn(deps, ask, frames, out);
  } finally {
    await deps.chat.coaches.releaseLease(ask.personId, 'turn', token);
  }
}

export function postPint(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { tell } = bodyOf(pintBody, req);
    const person = personOf(res);
    const context = await contextOrRefuse(deps, person);
    const at = deps.now();
    const before = await deps.chat.pints.pressesSince(context.memberId, new Date(at.getTime() - HOUR_MS));
    await deps.chat.pints.record({ memberId: context.memberId, at, day: localDateOf(at, context.zone), tell });
    const lineId = tell === 'group' ? await deps.chat.events.pintLine(context.groupId, context.memberId, at) : null;
    deps.log.info('pint.pressed', { person: person.id, group: context.groupId, kind: tell, count: lineId === null ? 0 : 1, requestId: requestIdOf(res) });
    if (lineId !== null) pushLater(deps, { kind: 'pint', groupId: context.groupId, by: person.id, itemId: lineId });
    const out = streamOut(res);
    if (before >= PINT_PRESSES_AN_HOUR) {
      out.error('limit_reached');
      out.end(NO_REPLY);
      return;
    }
    await answerWithAuto(deps, { personId: person.id, coach: 'auto', requestId: requestIdOf(res) }, out);
  };
}

export function deletePintFollowUp(deps: Deps) {
  return async (_req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    const context = await contextOrRefuse(deps, person);
    const at = deps.now();
    await deps.chat.pints.acknowledge(context.memberId, localDateOf(at, context.zone), at);
    deps.log.info('pint.acknowledged', { person: person.id, group: context.groupId, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

/** The follow-up Today carries: yesterday's latest press in the group's zone, not acknowledged. */
export async function pintFollowUpOf(
  deps: Pick<AppDeps, 'chat'>,
  memberId: string,
  today: string,
): Promise<Readonly<{ followUp: Readonly<{ pressedAt: string }> | null }>> {
  const pressedAt = await deps.chat.pints.followUpOf(memberId, addDays(today, -1));
  return { followUp: pressedAt === null ? null : { pressedAt: pressedAt.toISOString() } };
}
