// A write that hangs off a membership and a leave exclude each other on the member's row
// (docs/api.md, "Leaving a group"). The lock order is the one leaving takes: the group's row, the
// group's lines (chat/events-store.ts lockLines), then the member's row (groups/leaving.ts).
//
// - A write of a membership's rows (targets, a dry answer, a check-in) is one statement that locks
//   the member's row through CURRENT_MEMBER and writes only while the membership has not ended; a
//   pint press does the same in a transaction (lockCurrent, then its count and its row). Neither
//   takes another lock, so it never waits while holding one a leave needs first.
// - A write of a member's line takes the group's lines first, then the member's row (lockCurrent).
// - A leave locks the member's row before it deletes anything, so a write either lands before the
//   leave (and the leave deletes it) or waits and then finds the membership ended.
// A write that finds it ended throws MembershipEnded: the person is in no group, 404 no_group.
//
// A write that goes to several of a person's groups at once (a check-in, a dry answer, targets, a
// plan: inEveryGroup) runs in one transaction and takes each group in one fixed order, by group id:
// the group's lines, then the member's row, then the next group. Two such writes, or one and a
// leave, so never wait on each other in a circle. A group whose membership has ended by then is
// passed over; when every one has, MembershipEnded.

import { lockLines } from '../chat/events-store.js';
import type { Db, Queryable } from '../people/db.js';

/** A CTE that locks the member's row ($1) while the membership has not ended; `FROM current` writes. */
export const CURRENT_MEMBER = 'WITH current AS (SELECT id FROM members WHERE id = $1 AND left_at IS NULL FOR UPDATE)';

export class MembershipEnded extends Error {
  constructor() {
    super('The membership ended while the write was in flight.');
    this.name = 'MembershipEnded';
  }
}

/** Inside a transaction: locks the member's row; throws MembershipEnded when the membership has ended. */
export async function lockCurrent(tx: Queryable, memberId: string): Promise<void> {
  const found = await tx.query('SELECT 1 FROM members WHERE id = $1 AND left_at IS NULL FOR UPDATE', [memberId]);
  if (found.rows.length === 0) throw new MembershipEnded();
}

/** Whether the membership is current now (read after a write that wrote nothing). */
export async function isCurrent(q: Queryable, memberId: string): Promise<boolean> {
  const found = await q.query('SELECT 1 FROM members WHERE id = $1 AND left_at IS NULL', [memberId]);
  return found.rows.length > 0;
}

/** One of a person's memberships a write goes to. */
export type GroupTarget = Readonly<{ memberId: string; groupId: string }>;

/** In one transaction, `write` for each target still current, the groups in id order, each under its
 * lines lock and its member's row; the results in the targets' order, null for one passed over. */
export async function inEveryGroup<T extends GroupTarget, R>(
  db: Db,
  targets: readonly T[],
  write: (tx: Queryable, target: T) => Promise<R>,
): Promise<(R | null)[]> {
  return db.transaction(async (tx) => {
    const ordered = [...targets].sort((a, b) => (a.groupId < b.groupId ? -1 : a.groupId > b.groupId ? 1 : 0));
    const done = new Map<string, R>();
    for (const target of ordered) {
      await lockLines(tx, target.groupId);
      const current = await tx.query('SELECT 1 FROM members WHERE id = $1 AND left_at IS NULL FOR UPDATE', [target.memberId]);
      if (current.rows.length > 0) done.set(target.memberId, await write(tx, target));
    }
    if (done.size === 0) throw new MembershipEnded();
    return targets.map((target) => (done.has(target.memberId) ? (done.get(target.memberId) as R) : null));
  });
}
