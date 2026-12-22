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
import { aboutOf, inQuietHours, itemOf, opensToPush, planOf, type Planned, type PushEvent } from './rules.js';
import type { KeptTicket, Listener } from './store.js';
import type { PushKind } from './words.js';

/** At most this many pushes reach a person in the group's day. */
export const PUSHES_A_DAY = 12;
/** At most one `message` push a person in this long. */
export const MESSAGE_GAP_MS = 15 * 60_000;
/** At most one `cheer` push a person in this long. */
export const CHEER_GAP_MS = 60 * 60_000;
/** At most one `together` push a person in this long, however many rooms are opened. */
export const TOGETHER_GAP_MS = 15 * 60_000;
/** The kinds with a gap. */
const GAPS: Readonly<Partial<Record<PushKind, number>>> = { message: MESSAGE_GAP_MS, cheer: CHEER_GAP_MS, together: TOGETHER_GAP_MS };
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

/** One group's pushes for an act, before quiet hours: who, and when it is on that group's clock. */
type GroupPlan = Readonly<{ event: PushEvent; title: string; local: Readonly<{ date: string; minutes: number }>; planned: readonly Planned[]; quiet: ReadonlyMap<string, Listener> }>;

async function groupPlanOf(deps: PushDeps, event: PushEvent, at: Date): Promise<GroupPlan | null> {
  const state = await deps.groups.stateOf(event.groupId, at);
  const about = aboutOf(event);
  const listeners = await deps.push.store.listenersIn(event.groupId, about);
  const subject = about === null ? null : listeners.find((listener) => listener.personId === about);
  if (subject === undefined || (subject !== null && (!subject.agreed || subject.erasing))) return null;
  const open = listeners.filter(opensToPush);
  const quiet = new Map(open.map((listener) => [listener.personId, listener] as const));
  return { event, title: state.name, local: localNowOf(at, state.timeZone), planned: planOf(event, state, open), quiet };
}

/** Each person keeps their push only in the first group (in the order given) that plans one for them. */
function firstOnly(plans: readonly GroupPlan[]): GroupPlan[] {
  return plans.map((plan, index) => {
    const earlier = new Set(plans.slice(0, index).flatMap((one) => one.planned.map((push) => push.personId)));
    return { ...plan, planned: plan.planned.filter((push) => !earlier.has(push.personId)) };
  });
}

async function sendPlan(deps: PushDeps, plan: GroupPlan, at: Date): Promise<void> {
  const awake = plan.planned.filter((push) => {
    const listener = plan.quiet.get(push.personId);
    return listener !== undefined && !inQuietHours(listener.settings.quiet, plan.local.minutes);
  });
  const pushes = await claimed(deps, await withTokens(deps, awake), plan.local.date, at);
  await deliver(deps, plan.event, plan.title, pushes, at);
}

/**
 * One act kept in several groups (a check-in, a plan: docs/api.md, "More than one group"): each
 * other person is pushed once, from the first group in the order given that would push them (its
 * mute, blocks and words), and then only outside their quiet hours on that group's clock. `told` is
 * the same act in groups it was sent for before: who those would push is passed over, and nothing is
 * sent for them again.
 */
export async function sendPushOnce(deps: PushDeps, events: readonly PushEvent[], told: readonly PushEvent[] = []): Promise<void> {
  if (events.length === 0) return;
  const at = deps.now();
  const plans = await Promise.all([...told, ...events].map((event) => groupPlanOf(deps, event, at)));
  for (const plan of firstOnly(plans.filter((one): one is GroupPlan => one !== null))) {
    if (!told.includes(plan.event)) await sendPlan(deps, plan, at);
  }
}

/** Sends the event's pushes now. */
export async function sendPush(deps: PushDeps, event: PushEvent): Promise<void> {
  await sendPushOnce(deps, [event]);
}

/** Sends one act's pushes, kept in several groups, after the route has answered. */
export function pushOnceLater(deps: PushDeps, events: readonly PushEvent[], told: readonly PushEvent[] = []): void {
  if (events.length === 0) return;
  deps.later.run('push', () => sendPushOnce(deps, events, told));
}

/** Sends the event's pushes after the route has answered. */
export function pushLater(deps: PushDeps, event: PushEvent): void {
  deps.later.run('push', () => sendPush(deps, event));
}
