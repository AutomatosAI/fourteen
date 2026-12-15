// Finding out you are no longer in a group (US-119, US-120): the group the phone last saw the
// person in (GET /v1/me's `group`, kept on the phone so a removal while the app was closed is
// noticed at the next launch), against the group the server answers now. When a group the phone
// saw is gone, the phone clears it (on-phone.ts) and, unless the person left it themselves on this
// phone, start or join says "You're no longer in {group}." (never an error screen). Pure: the
// gate's hook (use-no-longer-in.ts) keeps the entry and the line.

import { z } from 'zod';

export const LAST_GROUP_STORAGE_KEY = 'fourteen.last-group';

export const GroupSeenSchema = z.object({ id: z.string().min(1), name: z.string().min(1) });
export type GroupSeen = z.infer<typeof GroupSeenSchema>;

export const LastGroupSchema = GroupSeenSchema.nullable();

/** What the gate does with the group the server answered. */
export type GroupWatch =
  /** Nothing changed: the phone's entry stands. */
  | Readonly<{ kind: 'same' }>
  /** In a group the phone had not seen (a first read, a new group, a renamed one): keep it. */
  | Readonly<{ kind: 'seen'; group: GroupSeen }>
  /**
   * A group the phone saw is gone: clear it from the phone (unless the person's own leaving did),
   * and tell them when they did not leave it themselves.
   */
  | Readonly<{ kind: 'lost'; name: string; tell: boolean; clear: boolean }>;

const SAME: GroupWatch = Object.freeze({ kind: 'same' });

const sameGroup = (a: GroupSeen | null, b: GroupSeen | null) =>
  a === null || b === null ? a === b : a.id === b.id && a.name === b.name;

/**
 * The step for the group the server answered now. `lastSeen` is the phone's entry; `leftHere` the
 * id of a group the person left on this phone in this launch (their own leave cleared it already).
 */
export function watchGroup(
  lastSeen: GroupSeen | null,
  now: GroupSeen | null,
  leftHere: string | null,
): GroupWatch {
  if (sameGroup(lastSeen, now)) return SAME;
  // in a group: kept (a new one replaces the old; the person joined it, so nothing is said)
  if (now !== null) return { kind: 'seen', group: { id: now.id, name: now.name } };
  const chosen = lastSeen !== null && lastSeen.id === leftHere;
  return { kind: 'lost', name: lastSeen?.name ?? '', tell: !chosen, clear: !chosen };
}

/**
 * A change of group: the phone saw one group and the server answers another. What the phone holds
 * of the old one is cleared at once (on-phone.ts), as on a removal, and nothing is said: the
 * person joined the new one.
 */
export function groupChanged(lastSeen: GroupSeen | null, now: GroupSeen | null): boolean {
  return lastSeen !== null && now !== null && lastSeen.id !== now.id;
}

/** What the session holds between reads: the group to name in the line, and the leaving mark. */
export type GroupNotice = Readonly<{ line: string | null; leftHere: string | null }>;

/**
 * The session's notice after a step. A group seen (a first read, a new one, the same one joined
 * again) ends the line and the leaving mark: someone who left a group on this phone, joined it
 * again and is then removed is told, and the phone is cleared. A group lost is named in the line
 * unless the person left it themselves.
 */
export function noticeAfter(notice: GroupNotice, step: GroupWatch): GroupNotice {
  if (step.kind === 'seen') return { line: null, leftHere: null };
  if (step.kind === 'lost' && step.tell) return { line: step.name, leftHere: notice.leftHere };
  return { line: notice.line, leftHere: notice.leftHere };
}
