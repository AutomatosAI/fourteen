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

import type { Queryable } from '../people/db.js';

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
