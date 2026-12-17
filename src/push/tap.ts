// Where a tap on a push goes (docs/api.md, Push): the server writes every push's words and the app
// adds nothing; the app only reads its `data` ({ kind, groupId, id? }, parsed with zod; anything
// else is ignored) against the person's current group. A push for that group opens the group chat
// at its item, or at the newest page when it names none; a push for a group the person is no
// longer in (they left, were removed, or are in none) goes nowhere. The week's challenge and a
// friend's plan (PRD-002), and a friend training now (PRD-004), open Today instead, where the
// challenge, "Training tomorrow?" and "Training now" are; a cheer opens the chat at the line cheered,
// and a league crown (PRD-004) the League view on Boards. With several groups (PRD-003 US-301) a push is about
// one of them (tapGroup): the app puts that group on screen first, then opens it; a push for a
// group the person is not in goes nowhere. Pure: usePushTaps (use-push.ts)
// listens, and PushTaps.tsx opens the chat with the answer.

import { LEAGUE_KINDS, PushDataSchema, TODAY_KINDS, type PushData } from './schemas';

export type TapTarget =
  | Readonly<{ kind: 'chat_item'; itemId: string }>
  | Readonly<{ kind: 'chat_newest' }>
  | Readonly<{ kind: 'today' }>
  | Readonly<{ kind: 'league' }>
  | Readonly<{ kind: 'nowhere' }>;

const NOWHERE: TapTarget = Object.freeze({ kind: 'nowhere' });
const NEWEST: TapTarget = Object.freeze({ kind: 'chat_newest' });
const TODAY: TapTarget = Object.freeze({ kind: 'today' });
const LEAGUE: TapTarget = Object.freeze({ kind: 'league' });

/**
 * Each tap once in a run of the app: true the first time an id is offered, false after. Held
 * outside the screen that listens, so the tap that opened the app is not handled a second time
 * when that screen mounts again (a sign-out and sign-in, a new person on the phone).
 */
export function onceEach(): (id: string) => boolean {
  let seen: ReadonlySet<string> = new Set();
  return (id) => {
    if (seen.has(id)) return false;
    seen = new Set([...seen, id]);
    return true;
  };
}

/** A push's data as the contract has it; null for anything else. */
export function pushDataOf(data: unknown): PushData | null {
  const read = PushDataSchema.safeParse(data);
  return read.success ? read.data : null;
}

/** The group a push is about, when it is one of the person's groups; null otherwise. */
export function tapGroup(data: unknown, groupIds: readonly string[]): string | null {
  const push = pushDataOf(data);
  return push !== null && groupIds.includes(push.groupId) ? push.groupId : null;
}

/** Where a tap goes, for the person's current group's id (null when they are in none). */
export function tapTarget(data: unknown, currentGroupId: string | null): TapTarget {
  const push = pushDataOf(data);
  if (push === null || currentGroupId === null || push.groupId !== currentGroupId) return NOWHERE;
  if (TODAY_KINDS.includes(push.kind)) return TODAY;
  if (LEAGUE_KINDS.includes(push.kind)) return LEAGUE;
  return push.id === undefined ? NEWEST : Object.freeze({ kind: 'chat_item', itemId: push.id });
}
