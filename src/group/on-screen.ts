// The group on screen (PRD-003 US-301): a person may be in up to five groups, and Today, Group,
// Boards and Me's month are about one at a time. GET /v1/me lists the person's groups, the one
// joined first first; the one picked last is kept on the phone, in the encrypted store, for the
// person signed in (use-on-screen.ts), and a group the person is no longer in falls back to the
// first of them. A server before several groups sends `group` and no `groups`: its one group is
// then the list, and no call names a group (`send` false), as the app did before. Each group's
// `mark` changes when its chat does: the phone keeps the last one it saw for each group, and a
// group whose mark differs carries a dot. Pure: the hooks are use-on-screen.ts.

import { z } from 'zod';

import type { Me } from '../onboarding/me';
import type { Role } from './schemas';

/** The most groups a person can be in at once (docs/api.md, Groups). */
export const GROUPS_MOST = 5;

/** One of the person's groups, as GET /v1/me lists it. */
export type MyGroup = Readonly<{ id: string; name: string; role: Role; mark: string | null }>;

/** Which group a call is about, and whether the server takes `?group=` (US-301) at all. */
export type GroupScope = Readonly<{ id: string; send: boolean }>;

/** The person's groups, the one joined first first; from `group` alone on an older server. */
export function groupsOf(me: Me): readonly MyGroup[] {
  if (me.groups !== undefined) {
    return me.groups.map((group) => ({
      id: group.id,
      name: group.name,
      role: group.role,
      mark: group.mark ?? null,
    }));
  }
  return me.group === null ? [] : [{ ...me.group, mark: null }];
}

/** Whether the server knows several groups, and so takes `?group=` on a call about one. */
export function takesGroup(me: Me): boolean {
  return me.groups !== undefined;
}

/** The group picked when the person is still in it, else the first of their groups. */
export function onScreenOf(groups: readonly MyGroup[], picked: string | null): MyGroup | null {
  return groups.find((group) => group.id === picked) ?? groups[0] ?? null;
}

/** The scope a call about the group on screen goes with; null while the person is in none. */
export function scopeOf(me: Me, picked: string | null): GroupScope | null {
  const group = onScreenOf(groupsOf(me), picked);
  return group === null ? null : { id: group.id, send: takesGroup(me) };
}

/** Another group can be started or joined: fewer than five. */
export function canAddGroup(groups: readonly MyGroup[]): boolean {
  return groups.length < GROUPS_MOST;
}

/**
 * The person as last read, with a group just started or joined added at the end, so it can come on
 * screen before GET /v1/me is read again (never a flash of the group before). Only for a person
 * already listed in a group by a server that lists groups: a first group, or an older server, waits
 * for the read, which moves the onboarding gate.
 */
export function withNewGroup(me: Me, group: MyGroup): Me {
  const listed = me.groups;
  if (listed === undefined || listed.length === 0) return me;
  if (listed.some((one) => one.id === group.id)) return me;
  return { ...me, groups: [...listed, { ...group }] };
}

/** The group to show once the person has left `leftId`: the next in the list, else the one before. */
export function nextAfterLeaving(groups: readonly MyGroup[], leftId: string): MyGroup | null {
  const at = groups.findIndex((group) => group.id === leftId);
  if (at < 0) return groups[0] ?? null;
  return groups[at + 1] ?? groups[at - 1] ?? null;
}

/** The store entry of the group picked: whose phone it is and the group's id. */
export const ON_SCREEN_STORAGE_KEY = 'fourteen.group-on-screen';

export const PickedSchema = z
  .object({ owner: z.string().min(1), groupId: z.string().min(1) })
  .nullable();
export type Picked = z.infer<typeof PickedSchema>;

/** The group the person picked last; null when none is kept, or the entry is someone else's. */
export function pickedFor(kept: Picked, owner: string | null): string | null {
  return kept !== null && owner !== null && kept.owner === owner ? kept.groupId : null;
}

/** The store entry of the marks seen: whose phone it is, and each group's last mark seen. */
export const MARKS_STORAGE_KEY = 'fourteen.group-marks';

/** At most one mark a group, for at most this many groups (the five, and room to spare). */
const MARKS_MOST = GROUPS_MOST * 2;

export const MarksSchema = z
  .object({
    owner: z.string().min(1),
    marks: z
      .record(z.string().min(1), z.string())
      .refine((marks) => Object.keys(marks).length <= MARKS_MOST),
  })
  .nullable();
export type KeptMarks = z.infer<typeof MarksSchema>;

export type Marks = Readonly<Record<string, string>>;

const NO_MARKS: Marks = Object.freeze({});

/** The person's marks seen; none when none are kept, or the entry is someone else's. */
export function marksFor(kept: KeptMarks, owner: string | null): Marks {
  return kept !== null && owner !== null && kept.owner === owner ? kept.marks : NO_MARKS;
}

/** A dot: the group's chat changed since this phone last saw it. A group never seen has none. */
export function hasNews(group: MyGroup, marks: Marks): boolean {
  const seen = marks[group.id];
  return group.mark !== null && seen !== undefined && seen !== group.mark;
}

/**
 * The marks once the person's groups are listed: a group seen for the first time starts from its
 * mark now (no dot), and a group the person is no longer in is forgotten. The same object when
 * nothing changes, so a caller writes only a change.
 */
export function marksListed(marks: Marks, groups: readonly MyGroup[]): Marks {
  const next: Marks = Object.fromEntries(
    groups.flatMap((group) => {
      const kept = marks[group.id] ?? group.mark;
      return kept === null ? [] : [[group.id, kept] as const];
    }),
  );
  return sameMarks(marks, next) ? marks : Object.freeze(next);
}

/** The marks once a group's chat has been read: its mark now is the last one seen. */
export function marksRead(marks: Marks, group: MyGroup): Marks {
  if (group.mark === null || marks[group.id] === group.mark) return marks;
  return Object.freeze({ ...marks, [group.id]: group.mark });
}

/** The marks without a group the person is no longer in. */
export function marksWithout(marks: Marks, groupId: string): Marks {
  if (marks[groupId] === undefined) return marks;
  return Object.freeze(Object.fromEntries(Object.entries(marks).filter(([id]) => id !== groupId)));
}

function sameMarks(a: Marks, b: Marks): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}
