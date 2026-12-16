// Finding out you are no longer in a group (US-119, US-120; several groups, PRD-003 US-301): the
// groups the phone last saw the person in (GET /v1/me's `groups`, or `group` from an older server;
// kept on the phone so a removal while the app was closed is noticed at the next launch), against
// the groups the server answers now. Each group the phone saw that is gone is cleared from the
// phone (on-phone.ts) and, unless the person left it themselves on this phone, they are told
// "You're no longer in {group}." (on start or join when it was their last group, else in passing;
// never an error screen). Another group of theirs is not touched. Pure: the gate's hook
// (use-no-longer-in.ts) keeps the entry and the line.

import { z } from 'zod';

import { GROUPS_MOST } from '../group/on-screen';

export const LAST_GROUP_STORAGE_KEY = 'fourteen.last-group';

export const GroupSeenSchema = z.object({ id: z.string().min(1), name: z.string().min(1) });
export type GroupSeen = z.infer<typeof GroupSeenSchema>;

/** One group in the entry (as an app before several groups kept it), or the list of them. */
export const LastGroupSchema = z
  .union([GroupSeenSchema.transform((group) => [group]), z.array(GroupSeenSchema).max(GROUPS_MOST)])
  .nullable();

/** A group the phone saw that the server no longer answers. */
export type GroupLost = Readonly<{ id: string; name: string; tell: boolean; clear: boolean }>;

/** What the gate does with the groups the server answered. */
export type GroupWatch =
  /** Nothing changed: the phone's entry stands. */
  | Readonly<{ kind: 'same' }>
  /**
   * The groups changed (one joined, renamed or gone): keep `seen`; clear each group lost (unless
   * the person's own leaving did), and tell them of one they did not leave themselves.
   */
  | Readonly<{ kind: 'changed'; seen: readonly GroupSeen[]; lost: readonly GroupLost[] }>;

const SAME: GroupWatch = Object.freeze({ kind: 'same' });

const sameGroups = (a: readonly GroupSeen[], b: readonly GroupSeen[]) =>
  a.length === b.length &&
  a.every((group, at) => group.id === b[at]?.id && group.name === b[at]?.name);

/**
 * The step for the groups the server answered now. `lastSeen` is the phone's entry; `leftHere` the
 * id of a group the person left on this phone in this launch (their own leave cleared it already).
 */
export function watchGroups(
  lastSeen: readonly GroupSeen[],
  now: readonly GroupSeen[],
  leftHere: string | null,
): GroupWatch {
  if (sameGroups(lastSeen, now)) return SAME;
  const lost = lastSeen
    .filter((seen) => !now.some((group) => group.id === seen.id))
    .map((seen) => {
      const chosen = seen.id === leftHere;
      return { id: seen.id, name: seen.name, tell: !chosen, clear: !chosen };
    });
  return { kind: 'changed', seen: now.map(({ id, name }) => ({ id, name })), lost };
}

/** What the session holds between reads: the group to name in the line, and the leaving mark. */
export type GroupNotice = Readonly<{ line: string | null; leftHere: string | null }>;

/**
 * The session's notice after a step. A group lost that the person did not leave themselves is
 * named in the line. A group the person joined (a first read, a new one, the same one joined
 * again) ends the line and the leaving mark: someone who left a group on this phone, joined it
 * again and is then removed is told, and the phone is cleared.
 */
export function noticeAfter(
  notice: GroupNotice,
  step: GroupWatch,
  joined: boolean = false,
): GroupNotice {
  if (step.kind === 'same') return notice;
  const told = step.lost.filter((group) => group.tell).at(-1);
  if (told !== undefined) return { line: told.name, leftHere: joined ? null : notice.leftHere };
  return joined ? { line: null, leftHere: null } : notice;
}

/** Whether the step brought a group the phone had not seen. */
export function joinedOne(lastSeen: readonly GroupSeen[], step: GroupWatch): boolean {
  return (
    step.kind === 'changed' &&
    step.seen.some((group) => !lastSeen.some((seen) => seen.id === group.id))
  );
}
