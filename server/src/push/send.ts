// Sending a push event: the group read, the listeners and their gates (rules.ts), each push claimed
// against the person's day (at most PUSHES_A_DAY, one `message` in any MESSAGE_GAP_MS and one `cheer`
// in any CHEER_GAP_MS), then one call to Expo for every token of every person left. Routes call
// `pushLater`, so a push never holds up an answer; a failure is logged by its kind and dropped, with
// no retry. Expo's tickets are kept for the receipts job (receipts.ts); a token Expo says is not
// registered is deleted at once.
//
// The log line holds the group, the kind and a count: never words, never a name.

import type { AppDeps } from '../deps.js';
import { localNowOf } from '../scoring/index.js';
import { PUSH_CHANNEL_ID, PUSH_PRIORITY, PushError, type ExpoMessage, type Ticket } from './expo.js';
import { aboutOf, itemOf, passesGates, planOf, type Planned, type PushEvent } from './rules.js';
import type { KeptTicket } from './store.js';
import type { PushKind } from './words.js';

/** At most this many pushes reach a person in the group's day. */
export const PUSHES_A_DAY = 12;
/** At most one `message` push a person in this long. */
export const MESSAGE_GAP_MS = 15 * 60_000;
/** At most one `cheer` push a person in this long. */
export const CHEER_GAP_MS = 60 * 60_000;
/** The kinds with a gap. */
const GAPS: Readonly<Partial<Record<PushKind, number>>> = { message: MESSAGE_GAP_MS, cheer: CHEER_GAP_MS };
/** Expo's receipts are read this long after a push. */
export const RECEIPT_AFTER_MS = 15 * 60_000;

export type PushDeps = Pick<AppDeps, 'groups' | 'push' | 'log' | 'now' | 'later'>;

type Sendable = Planned & Readonly<{ tokens: readonly string[] }>;

async function claimed(deps: PushDeps, planned: readonly Sendable[], day: string, at: Date): Promise<Sendable[]> {
  const kept: Sendable[] = [];
  for (const push of planned) {
    const ask = { personId: push.personId, kind: push.kind, day, at, cap: PUSHES_A_DAY, gapMs: GAPS[push.kind] ?? null };
    if (await deps.push.store.claim(ask)) kept.push(push);
  }
  return kept;
}

function messagesOf(sendable: readonly Sendable[], title: string, data: Readonly<Record<string, string>>): ExpoMessage[] {
  return sendable.flatMap((push) =>
    push.tokens.map((to) => ({
      to,
      title,
      body: push.body,
      data: { ...data, kind: push.kind },
      channelId: PUSH_CHANNEL_ID,
      priority: PUSH_PRIORITY,
    })),
  );
}

async function keep(deps: PushDeps, sendable: readonly Sendable[], tickets: readonly Ticket[], at: Date): Promise<void> {
  const personOf = new Map(sendable.flatMap((push) => push.tokens.map((token) => [token, push.personId] as const)));
  const kept: KeptTicket[] = tickets.flatMap((ticket) => {
    const personId = personOf.get(ticket.token);
    return ticket.kind === 'ok' && personId !== undefined ? [{ ticketId: ticket.id, personId, token: ticket.token }] : [];
  });
  await deps.push.store.keepTickets(kept, new Date(at.getTime() + RECEIPT_AFTER_MS));
  for (const ticket of tickets.filter((one) => one.kind === 'gone')) await deps.push.store.dropToken(ticket.token);
  const dropped = tickets.filter((one) => one.kind === 'gone').length;
  if (dropped > 0) deps.log.info('push.token_dropped', { count: dropped });
}

/** The planned pushes of people with a token: a person with none is not counted against the cap. */
async function withTokens(deps: PushDeps, planned: readonly Planned[]): Promise<Sendable[]> {
  const tokens = await deps.push.store.tokensOf(planned.map((push) => push.personId));
  return planned.flatMap((push) => {
    const held = tokens.get(push.personId) ?? [];
    return held.length === 0 ? [] : [{ ...push, tokens: held }];
  });
}

async function deliver(deps: PushDeps, event: PushEvent, title: string, sendable: readonly Sendable[], at: Date): Promise<void> {
  const item = itemOf(event);
  const messages = messagesOf(sendable, title, { groupId: event.groupId, ...(item === null ? {} : { id: item }) });
  if (messages.length === 0) return;
  try {
    await keep(deps, sendable, await deps.push.expo.send(messages), at);
    deps.log.info('push.sent', { group: event.groupId, kind: event.kind, count: messages.length });
  } catch (error) {
    if (!(error instanceof PushError)) throw error;
    deps.log.warn('push.failed', { group: event.groupId, kind: error.kind, ...(error.status === null ? {} : { status: error.status }) });
  }
}

/** Sends the event's pushes now. */
export async function sendPush(deps: PushDeps, event: PushEvent): Promise<void> {
  const at = deps.now();
  const state = await deps.groups.stateOf(event.groupId, at);
  const about = aboutOf(event);
  const listeners = await deps.push.store.listenersIn(event.groupId, about);
  const subject = about === null ? null : listeners.find((listener) => listener.personId === about);
  if (subject === undefined || (subject !== null && (!subject.agreed || subject.erasing))) return;
  const local = localNowOf(at, state.timeZone);
  const open = listeners.filter((listener) => passesGates(listener, local.minutes));
  const planned = await withTokens(deps, planOf(event, state, open));
  const pushes = await claimed(deps, planned, local.date, at);
  await deliver(deps, event, state.name, pushes, at);
}

/** Sends the event's pushes after the route has answered. */
export function pushLater(deps: PushDeps, event: PushEvent): void {
  deps.later.run('push', () => sendPush(deps, event));
}
