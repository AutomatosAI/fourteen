// Who a push goes to, and with which words (docs/api.md, "What is pushed"). Pure: the listeners and
// the group come in as arguments. send.ts reads them, claims each push against the day's cap and the
// 15-minute rule, and sends.
//
// In order, for each listener the kind picks:
// - nobody is pushed about their own act, and the one whose mention started a coach's reply gets no
//   push for that reply;
// - the race's pushes (check_in, plan, challenge_set, trained_today, training_now, together, league_crown) not to a
//   member who stepped back;
// - not to a person who has not agreed to a wording the gate takes, or whose delete-all has begun;
// - not from a group the person muted (every kind);
// - nothing about a person to someone who blocked them (a blocked person's mention included), and a
//   cheer, a plan, a start or a big night not to someone the person blocked either (they cannot see it);
// - not in the person's quiet hours, on the group's clock.
// None of these counts towards the day's cap.

import type { Coach } from '../chat/coaches.js';
import { sharingOf, tellsOnStart } from '../groups/sharing.js';
import type { GroupState } from '../groups/store.js';
import type { PersonId } from '../people/ids.js';
import type { CheckInType } from '../scoring/index.js';
import type { Listener, Quiet } from './store.js';
import { COACH_NAMES, PUSH_WORDS, type PushKind } from './words.js';

export type PushEvent =
  | Readonly<{ kind: 'post'; groupId: string; by: PersonId; mentioned: readonly PersonId[]; itemId: string }>
  | Readonly<{ kind: 'coach_reply'; groupId: string; coach: Coach; askedBy: PersonId; itemId: string | null }>
  | Readonly<{ kind: 'check_in'; groupId: string; by: PersonId; type: CheckInType; minutes: number; itemId: string }>
  | Readonly<{ kind: 'pint'; groupId: string; by: PersonId; itemId: string }>
  | Readonly<{ kind: 'round_up'; groupId: string }>
  | Readonly<{ kind: 'trained_today'; groupId: string; trained: number; total: number; to: readonly PersonId[] }>
  | Readonly<{ kind: 'challenge_set'; groupId: string; itemId: string }>
  | Readonly<{ kind: 'cheer'; groupId: string; by: PersonId; to: PersonId; itemId: string }>
  | Readonly<{ kind: 'plan'; groupId: string; by: PersonId; itemId: string }>
  | Readonly<{ kind: 'training_now'; groupId: string; by: PersonId }>
  | Readonly<{ kind: 'big_night'; groupId: string; by: PersonId; itemId: string }>
  /** A room opened in the group (docs/api.md, "Train together"): its workout's title when it is the library's,
   * else null; and the memberIds the room is hidden from because of whose workout it is. */
  | Readonly<{ kind: 'together'; groupId: string; by: PersonId; title: string | null; hiddenFrom: ReadonlySet<string> }>
  /** A league week's crown, to a group that took it (leagues/crowns.ts). */
  | Readonly<{ kind: 'league_crown'; groupId: string; itemId: string }>;

export type Planned = Readonly<{ personId: PersonId; kind: PushKind; body: string }>;

/** The person a push is about, if any. */
export function aboutOf(event: PushEvent): PersonId | null {
  switch (event.kind) {
    case 'post':
    case 'check_in':
    case 'pint':
    case 'cheer':
    case 'plan':
    case 'training_now':
    case 'together':
    case 'big_night':
      return event.by;
    default:
      return null;
  }
}

/** The timeline item a push opens, if any. */
export function itemOf(event: PushEvent): string | null {
  return 'itemId' in event ? event.itemId : null;
}

function nameOf(state: GroupState, personId: PersonId): string {
  return state.members.find((member) => member.personId === personId)?.displayName ?? '';
}

function others(listeners: readonly Listener[], personId: PersonId): Listener[] {
  return listeners.filter((listener) => listener.personId !== personId);
}

function checkInPlan(event: Extract<PushEvent, { kind: 'check_in' }>, state: GroupState, listeners: readonly Listener[]): Planned[] {
  const by = state.members.find((member) => member.personId === event.by);
  if (by === undefined || !sharingOf(by).checkIns || !sharingOf(by).tellOnCheckIn) return [];
  const body = PUSH_WORDS.checkIn(by.displayName, event.type, event.minutes);
  return others(listeners, event.by)
    .filter((listener) => listener.settings.friendsCheckIns)
    .map((listener) => ({ personId: listener.personId, kind: 'check_in', body }));
}

function postPlan(event: Extract<PushEvent, { kind: 'post' }>, state: GroupState, listeners: readonly Listener[]): Planned[] {
  const name = nameOf(state, event.by);
  return others(listeners, event.by).map((listener) =>
    event.mentioned.includes(listener.personId)
      ? { personId: listener.personId, kind: 'mention', body: PUSH_WORDS.mention(name) }
      : { personId: listener.personId, kind: 'message', body: PUSH_WORDS.message(name) },
  );
}

/** A cheer goes to the one whose line it is; a plan to the others, unless the planner keeps their
 * check-ins to themselves. Neither reaches someone the person blocked. */
function everyDayPlan(event: Extract<PushEvent, { kind: 'cheer' | 'plan' }>, state: GroupState, listeners: readonly Listener[]): Planned[] {
  const by = state.members.find((member) => member.personId === event.by);
  if (by === undefined) return [];
  const open = others(listeners, event.by).filter((listener) => !listener.blockedByAbout);
  if (event.kind === 'cheer') {
    const body = PUSH_WORDS.cheer(by.displayName);
    return open.filter((listener) => listener.personId === event.to).map((listener) => ({ personId: listener.personId, kind: 'cheer', body }));
  }
  if (!sharingOf(by).checkIns) return [];
  const body = PUSH_WORDS.plan(by.displayName);
  return open.map((listener) => ({ personId: listener.personId, kind: 'plan', body }));
}

/** A start goes to the others who want friends' starts, while the one who started tells this group and
 * shares check-ins there. It does not reach someone they blocked. */
function trainingNowPlan(event: Extract<PushEvent, { kind: 'training_now' }>, state: GroupState, listeners: readonly Listener[]): Planned[] {
  const by = state.members.find((member) => member.personId === event.by);
  if (by === undefined || !tellsOnStart(by)) return [];
  const body = PUSH_WORDS.trainingNow(by.displayName);
  return others(listeners, event.by)
    .filter((listener) => listener.settings.friendsTrainingNow && !listener.blockedByAbout)
    .map((listener) => ({ personId: listener.personId, kind: 'training_now', body }));
}

/** A room goes to the others who want friends' starts, whatever the one who opened it shares: opening
 * it is telling this group, their choice each time. Not to someone they blocked, nor to anyone else the
 * room is hidden from, who cannot see it. */
function togetherPlan(event: Extract<PushEvent, { kind: 'together' }>, state: GroupState, listeners: readonly Listener[]): Planned[] {
  const body = PUSH_WORDS.together(nameOf(state, event.by), event.title);
  const hidden = new Set(state.members.filter((member) => event.hiddenFrom.has(member.memberId)).map((member) => member.personId));
  return others(listeners, event.by)
    .filter((listener) => listener.settings.friendsTrainingNow && !listener.blockedByAbout && !hidden.has(listener.personId))
    .map((listener) => ({ personId: listener.personId, kind: 'together', body }));
}

/** A told big night goes to the others, whatever the one it is about shares: telling is their choice
 * each time, as a pint press is. Not to someone they blocked, who cannot see the line. */
function bigNightPlan(event: Extract<PushEvent, { kind: 'big_night' }>, state: GroupState, listeners: readonly Listener[]): Planned[] {
  const body = PUSH_WORDS.bigNight(nameOf(state, event.by));
  return others(listeners, event.by)
    .filter((listener) => !listener.blockedByAbout)
    .map((listener) => ({ personId: listener.personId, kind: 'big_night', body }));
}

/** A league week's crown goes to every member of a group that took it, counted or not. */
function leagueCrownPlan(state: GroupState, listeners: readonly Listener[]): Planned[] {
  const body = PUSH_WORDS.leagueCrown(state.name);
  return listeners.map((listener) => ({ personId: listener.personId, kind: 'league_crown', body }));
}

/** PRD-004's pushes, and PRD-009's. */
type AheadPush = Extract<PushEvent, { kind: 'big_night' | 'training_now' | 'together' | 'league_crown' }>;
const AHEAD_PUSHES: ReadonlySet<PushEvent['kind']> = new Set(['big_night', 'training_now', 'together', 'league_crown']);

const isAheadPush = (event: PushEvent): event is AheadPush => AHEAD_PUSHES.has(event.kind);

function aheadPushesOf(event: AheadPush, state: GroupState, listeners: readonly Listener[]): Planned[] {
  switch (event.kind) {
    case 'big_night':
      return bigNightPlan(event, state, listeners);
    case 'training_now':
      return trainingNowPlan(event, state, listeners);
    case 'together':
      return togetherPlan(event, state, listeners);
    case 'league_crown':
      return leagueCrownPlan(state, listeners);
  }
}

/** The race's pushes: none reaches a member who stepped back in the group (docs/api.md, "Step
 * back"). Mentions, messages, the pint, big nights, the round-up and cheers still do. */
export const RACE_KINDS: ReadonlySet<PushKind> = new Set<PushKind>([
  'check_in',
  'plan',
  'challenge_set',
  'trained_today',
  'training_now',
  'together',
  'league_crown',
]);

/** Each push the event makes, before the gates; the race's pushes not to a member who stepped back. */
export function planOf(event: PushEvent, state: GroupState, listeners: readonly Listener[]): Planned[] {
  const steppedBack = new Set(state.members.filter((member) => member.steppedBack).map((member) => member.personId));
  const pushes = isAheadPush(event) ? aheadPushesOf(event, state, listeners) : pushesOf(event, state, listeners);
  return pushes.filter((push) => !(RACE_KINDS.has(push.kind) && steppedBack.has(push.personId)));
}

function pushesOf(event: Exclude<PushEvent, AheadPush>, state: GroupState, listeners: readonly Listener[]): Planned[] {
  switch (event.kind) {
    case 'post':
      return postPlan(event, state, listeners);
    case 'coach_reply': {
      const body = PUSH_WORDS.message(COACH_NAMES[event.coach]);
      return others(listeners, event.askedBy).map((listener) => ({ personId: listener.personId, kind: 'message', body }));
    }
    case 'check_in':
      return checkInPlan(event, state, listeners);
    case 'pint': {
      const body = PUSH_WORDS.pint(nameOf(state, event.by));
      return others(listeners, event.by).map((listener) => ({ personId: listener.personId, kind: 'pint', body }));
    }
    case 'round_up':
      return listeners.map((listener) => ({ personId: listener.personId, kind: 'round_up', body: PUSH_WORDS.roundUp }));
    case 'trained_today': {
      const body = PUSH_WORDS.trainedToday(event.trained, event.total, event.to.length);
      return listeners
        .filter((listener) => event.to.includes(listener.personId))
        .map((listener) => ({ personId: listener.personId, kind: 'trained_today', body }));
    }
    case 'challenge_set':
      return listeners.map((listener) => ({ personId: listener.personId, kind: 'challenge_set', body: PUSH_WORDS.challengeSet }));
    case 'cheer':
    case 'plan':
      return everyDayPlan(event, state, listeners);
  }
}

/** True when `minutes` (of the group's day) falls in the quiet hours; a window may cross midnight. */
export function inQuietHours(quiet: Quiet, minutes: number): boolean {
  if (quiet === null) return false;
  return quiet.from < quiet.to ? minutes >= quiet.from && minutes < quiet.to : minutes >= quiet.from || minutes < quiet.to;
}

/** Whether a listener may be pushed at all, before the cap: agreed, not erasing, not muted, not
 * blocking the person it is about, not in their quiet hours. */
export function passesGates(listener: Listener, minutes: number): boolean {
  return opensToPush(listener) && !inQuietHours(listener.settings.quiet, minutes);
}

/** The gates but quiet hours: which group an act kept in several reaches a person from is chosen by
 * these (send.ts sendPushOnce), and the quiet hours then read on that group's clock. */
export function opensToPush(listener: Listener): boolean {
  return listener.agreed && !listener.erasing && !listener.muted && !listener.blocksAbout;
}
