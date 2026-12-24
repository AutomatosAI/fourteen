// The facts the watch sends (docs/watch-link.md, Facts, sent and handled): a dry answer and a workout it
// had. Each is taken once, in the order they were made, under the mark of the person here now, and is
// named as handled only when what it says has been kept on this phone: until then the watch keeps it and
// sends it again. One for anybody else is never handled and never named. Where a dry answer is kept is
// the phone's own outbox (src/today/outbox.ts), so it is sent as any other is. Pure over the desk's
// ports.

import { logger } from '../lib/logger';
import { keepWaiting, readWaiting } from '../today/outbox';
import type { Desk } from './desk';
import { withHandled } from './marks';
import { nameOf, type Message, type MessageOf } from './messages';
import { admit } from './messages-rules';
import { withFinish } from './runs';

export type FactPorts = Readonly<{
  /** A finish has been kept: it is offered again, and put on screen when there is room for it. */
  onFinish: (fact: MessageOf<'finished'>) => void;
}>;

type Fact = MessageOf<'dry'> | MessageOf<'finished'>;
const isFact = (message: Message): message is Fact =>
  message.kind === 'dry' || message.kind === 'finished';

/** An answer for that day given later, on this phone or on record with the server, stands. */
function laterStands({ kept, deps }: Desk, { at, body }: MessageOf<'dry'>): boolean {
  const waiting = readWaiting(deps.store()).find((each) => each.date === body.day);
  if (waiting !== undefined && Date.parse(waiting.givenAt) > at) return true;
  const answered = kept.note.get()?.answered.find((each) => each.day === body.day);
  return answered !== undefined && answered.at > at;
}

/** True once the answer is in the outbox, or a later one stands. */
function takeDry(desk: Desk, fact: MessageOf<'dry'>): boolean {
  if (laterStands(desk, fact)) return true;
  const { day: date, answer } = fact.body;
  const store = desk.deps.store();
  keepWaiting(store, { date, answer, givenAt: new Date(fact.at).toISOString() });
  const isThere = readWaiting(store).some((each) => each.date === date && each.answer === answer);
  if (isThere) desk.deps.onDry();
  return isThere;
}

/** True once the workout is kept as finished, or was before, or the iPhone had carried it on. */
function takeFinished(desk: Desk, fact: MessageOf<'finished'>, ports: FactPorts): boolean {
  const { runs, fresh } = withFinish(desk.kept.runs.get(), fact.body, desk.deps.now());
  if (!fresh) return true;
  if (!desk.kept.runs.set(runs)) return false;
  ports.onFinish(fact);
  return true;
}

/** Whether what the fact says is kept here; one that fails is left for the watch to send again. */
function taken(desk: Desk, fact: Fact, ports: FactPorts): boolean {
  try {
    return fact.kind === 'dry' ? takeDry(desk, fact) : takeFinished(desk, fact, ports);
  } catch (error) {
    const why = error instanceof Error ? error.name : typeof error;
    logger.warn('[watch] a fact was not kept', nameOf(fact), why);
    return false;
  }
}

/** Takes the facts; answers whether any was handled, so that the note is sent and names it. */
export function takeFacts(desk: Desk, messages: readonly Message[], ports: FactPorts): boolean {
  let handled = false;
  for (const fact of messages.filter(isFact).sort((a, b) => a.at - b.at)) {
    const entry = desk.person();
    // with nobody here, or a store that is memory alone, nothing may be called kept
    if (entry === null || !desk.deps.persistent()) return handled;
    const admission = admit(fact, { mark: entry.mark, seen: entry.handled });
    if (admission === 'seen') handled = true;
    if (admission !== 'take' || !taken(desk, fact, ports)) continue;
    handled = desk.here(withHandled(entry, fact.id)) || handled;
  }
  return handled;
}
