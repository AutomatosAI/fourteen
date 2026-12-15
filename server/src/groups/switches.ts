// A member's switches, kept on the membership (docs/api.md, "What the group sees" and "Push"): what
// the group sees of them, and their mute of the group. A new membership starts with the defaults.
//
// When `checkIns` changes, the member's check-in, plan and challenge-done lines take a new seq, so the
// other members' next poll sees them again: shown once more, or listed in `gone` (chat/visible.ts
// decides per reader).
// When the member goes on or off the score board, the group's crown and round-up lines take a new
// seq too, as what they show of the member changes.

import { z } from 'zod';

import { lockLines, NEXT_SEQ } from '../chat/events-store.js';
import type { Db } from '../people/db.js';
import type { Sharing } from './store.js';

const GroupRow = z.object({ group_id: z.string() });
const SharingRow = z.object({ shares_check_ins: z.boolean(), shares_dry_days: z.boolean() });

/** The group's lines are locked before the member's row: the order leaving takes them (groups/leaving.ts). */
export async function setSharing(db: Db, memberId: string, sharing: Sharing): Promise<void> {
  await db.transaction(async (tx) => {
    const { group_id: groupId } = GroupRow.parse((await tx.query('SELECT group_id FROM members WHERE id = $1', [memberId])).rows[0]);
    await lockLines(tx, groupId);
    const found = await tx.query('SELECT shares_check_ins, shares_dry_days FROM members WHERE id = $1 FOR UPDATE', [memberId]);
    const before = SharingRow.parse(found.rows[0]);
    await tx.query('UPDATE members SET shares_check_ins = $2, shares_dry_days = $3, tell_on_check_in = $4 WHERE id = $1', [
      memberId,
      sharing.checkIns,
      sharing.dryDays,
      sharing.tellOnCheckIn,
    ]);
    if (before.shares_check_ins !== sharing.checkIns) {
      await tx.query(
        `UPDATE chat_events SET seq = ${NEXT_SEQ}
          WHERE member_id = $1 AND type IN ('check_in', 'plan', 'challenge_done') AND removed_at IS NULL`,
        [memberId],
      );
    }
    const wasOn = before.shares_check_ins && before.shares_dry_days;
    if (wasOn === (sharing.checkIns && sharing.dryDays)) return;
    await tx.query(
      `UPDATE chat_events SET seq = ${NEXT_SEQ} WHERE group_id = $1 AND type IN ('crown', 'round_up') AND removed_at IS NULL`,
      [groupId],
    );
  });
}

export async function setMuted(db: Db, memberId: string, muted: boolean): Promise<void> {
  await db.query('UPDATE members SET muted = $2 WHERE id = $1', [memberId, muted]);
}
