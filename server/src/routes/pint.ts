// The pint button (signed in, behind the consent gate, in a group). docs/api.md, "The pint button".
//
// POST   /v1/pint             { tell: "auto" | "group" } → the stream of Auto's reply.
// DELETE /v1/pint/follow-up   acknowledges the next morning's follow-up.
//
// A press goes to the group `?group=` names (400 group_needed for a person in several who names
// none: docs/api.md, "More than one group"). The limits, the follow-up and its acknowledging are the
// person's, across their groups (chat/pint-store.ts); DELETE /v1/pint/follow-up needs no group named.
//
// A press is kept before anything else can fail, up to PINT_PRESSES_KEPT_AN_HOUR a person in any
// hour; past that it makes no row, no line and no push, and the stream is an `e:` line
// (limit_reached), then `end`. It is never refused for the turns-a-day limit, and does not count
// towards it. With "group", a pint line is written in the group's timeline, at most once a member
// in 30 minutes, and pushed to the group. Then Auto answers in the person's private thread with
// Auto, to a fixed line the server sends as the person's (words.ts PINT_TURN_MESSAGE), unless:
// - the member pressed more than PINT_PRESSES_AN_HOUR times in the last hour, or Auto has answered
//   PINT_ANSWERS_A_DAY of their presses in the last 24 hours: an `e:` line (limit_reached), then
//   `end`;
// - another of the person's turns is running: an `e:` line (turn_in_progress), then `end`.
// The day's count is read holding the person's turn lease, so two presses never both pass it.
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
import type { PersonId } from '../people/ids.js';
import type { Person } from '../people/store.js';
import { contextOrRefuse } from './days.js';
import { asRead, groupAskOf } from './which-group.js';
import { markLater } from '../usage/mark.js';

type Deps = Pick<AppDeps, 'automatos' | 'chat' | 'coaches' | 'days' | 'groups' | 'push' | 'log' | 'now' | 'tuning' | 'later' | 'usage'>;

/** Auto answers at most this many presses a member in an hour; past it a press is still kept. */
export const PINT_PRESSES_AN_HOUR = 6;
/** Auto answers at most this many presses a member in any 24 hours; past it a press is still kept. */
export const PINT_ANSWERS_A_DAY = 24;
/** At most this many presses a member are kept in any hour; past it a press keeps nothing. */
export const PINT_PRESSES_KEPT_AN_HOUR = 30;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
/** The end of a stream with no reply from Auto. */
const NO_REPLY = Object.freeze({ replyId: null });

/** The stream's only words: an `e:` line, then `end`. */
function refuseInStream(out: StreamOut, code: 'limit_reached' | 'turn_in_progress'): void {
  out.error(code);
  out.end(NO_REPLY);
}

type Pressed = Readonly<{ personId: PersonId; pressId: string }>;

/** Holding the turn lease: whether Auto may answer one more of the person's presses today (in any of
 * their groups); the press marked answered when it may. */
async function answerAllowed(deps: Deps, pressed: Pressed): Promise<boolean> {
  const since = new Date(deps.now().getTime() - DAY_MS);
  if ((await deps.chat.pints.answeredSince(pressed.personId, since)) >= PINT_ANSWERS_A_DAY) return false;
  await deps.chat.pints.markAnswered(pressed.pressId);
  return true;
}

async function answerWithAuto(deps: Deps, ask: TurnAsk, pressed: Pressed, out: StreamOut): Promise<void> {
  const token = await takeLease(deps, ask.personId, 'turn', deps.now());
  if (token === null) {
    refuseInStream(out, 'turn_in_progress');
    return;
  }
  try {
    if (!(await answerAllowed(deps, pressed))) {
      refuseInStream(out, 'limit_reached');
      return;
    }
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
    const groupAsk = groupAskOf(req);
    const person = personOf(res);
    const context = await contextOrRefuse(deps, person, groupAsk);
    const at = deps.now();
    const press = { personId: person.id, memberId: context.memberId, at, day: localDateOf(at, context.zone), tell };
    const recorded = await deps.chat.pints.record(press, { most: PINT_PRESSES_KEPT_AN_HOUR, withinMs: HOUR_MS });
    if (recorded.id === null) {
      deps.log.info('limit.reached', { call: 'pint', person: person.id, group: context.groupId, requestId: requestIdOf(res) });
      refuseInStream(streamOut(res), 'limit_reached');
      return;
    }
    markLater(deps, { personId: person.id, mark: 'usedCoach', at, groupIds: [context.groupId] });
    const lineId = tell === 'group' ? await deps.chat.events.pintLine(context.groupId, context.memberId, at) : null;
    deps.log.info('pint.pressed', { person: person.id, group: context.groupId, kind: tell, count: lineId === null ? 0 : 1, requestId: requestIdOf(res) });
    if (lineId !== null) pushLater(deps, { kind: 'pint', groupId: context.groupId, by: person.id, itemId: lineId });
    const out = streamOut(res);
    if (recorded.before >= PINT_PRESSES_AN_HOUR) {
      refuseInStream(out, 'limit_reached');
      return;
    }
    const ask: TurnAsk = { personId: person.id, coach: 'auto', requestId: requestIdOf(res) };
    await answerWithAuto(deps, ask, { personId: person.id, pressId: recorded.id }, out);
  };
}

export function deletePintFollowUp(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    const context = await contextOrRefuse(deps, person, asRead(groupAskOf(req)));
    const at = deps.now();
    await deps.chat.pints.acknowledge(person.id, localDateOf(at, context.zone), at);
    deps.log.info('pint.acknowledged', { person: person.id, group: context.groupId, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}

/** The count `GET /v1/today`'s `pint.lastSevenDays` carries: this long back from now. */
export const PINT_COUNTED_DAYS = 7;

/** The person's presses in the last seven days, across their groups: only they see it (US-306). */
export async function pintLastSevenDaysOf(deps: Pick<AppDeps, 'chat' | 'now'>, personId: PersonId): Promise<number> {
  return deps.chat.pints.pressesOfPersonSince(personId, new Date(deps.now().getTime() - PINT_COUNTED_DAYS * DAY_MS));
}

/** The follow-up Today carries: the person's latest press yesterday, in any of their groups (each
 * press's day in its group's zone), not acknowledged. */
export async function pintFollowUpOf(
  deps: Pick<AppDeps, 'chat'>,
  person: Person,
  today: string,
): Promise<Readonly<{ followUp: Readonly<{ pressedAt: string }> | null }>> {
  const pressedAt = await deps.chat.pints.followUpOf(person.id, addDays(today, -1));
  return { followUp: pressedAt === null ? null : { pressedAt: pressedAt.toISOString() } };
}
