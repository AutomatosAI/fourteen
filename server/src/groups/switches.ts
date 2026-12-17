// A member's switches, kept on the membership (docs/api.md, "What the group sees", "Step back" and
// "Push"): what the group sees of them, Step back, and their mute of the group. A new membership
// starts with the defaults.
//
// What anyone else sees is `sharingOf` (groups/sharing.ts), read before and after the change:
// - when what the group sees of the member's check-ins changes, their check-in, plan and
//   challenge-done lines take a new seq, so the other members' next poll sees them again: shown once
//   more, or listed in `gone` (chat/visible.ts decides per reader);
// - when the member goes on or off the score board, the group's crown and round-up lines take a new
//   seq too, as what they show of the member changes.
// - when the group is no longer told of the member's starts, the one it was told of goes (training/).
// Stepping back with both switches off moves nothing, as turning both off from a step back does: to
// everyone else the two are one.

import { z } from 'zod';

import { lockLines, NEXT_SEQ } from '../chat/events-store.js';
import type { Db } from '../people/db.js';
import { onScoreBoardOf, sharingOf, tellsOnStart, type Sharing, type SharingOfMember } from './sharing.js';

/** A PUT /v1/me/sharing: the three switches, and "tell on start" and Step back when they are named. */
export type SharingChange = Omit<Sharing, 'tellOnStart'> & Readonly<{ tellOnStart?: boolean; steppedBack?: boolean }>;

const GroupRow = z.object({ group_id: z.string() });
const SharingRow = z.object({
  shares_check_ins: z.boolean(),
  shares_dry_days: z.boolean(),
  tell_on_check_in: z.boolean(),
  tell_on_start: z.boolean(),
  stepped_back: z.boolean(),
});

function memberOfRow(row: z.infer<typeof SharingRow>): SharingOfMember {
  return {
    switches: {
      checkIns: row.shares_check_ins,
      dryDays: row.shares_dry_days,
      tellOnCheckIn: row.tell_on_check_in,
      tellOnStart: row.tell_on_start,
    },
    steppedBack: row.stepped_back,
  };
}

/** The member after the change: "tell on start" and Step back as they were when the change leaves them out. */
function memberAfter(before: SharingOfMember, change: SharingChange): SharingOfMember {
  const { checkIns, dryDays, tellOnCheckIn } = change;
  const tellOnStart = change.tellOnStart ?? before.switches.tellOnStart;
  return { switches: { checkIns, dryDays, tellOnCheckIn, tellOnStart }, steppedBack: change.steppedBack ?? before.steppedBack };
}

/** The group's lines are locked before the member's row: the order leaving takes them (groups/leaving.ts). */
export async function setSharing(db: Db, memberId: string, change: SharingChange, at: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const { group_id: groupId } = GroupRow.parse((await tx.query('SELECT group_id FROM members WHERE id = $1', [memberId])).rows[0]);
    await lockLines(tx, groupId);
    const found = await tx.query(
      `SELECT shares_check_ins, shares_dry_days, tell_on_check_in, tell_on_start, (stepped_back_at IS NOT NULL) AS stepped_back
         FROM members WHERE id = $1 FOR UPDATE`,
      [memberId],
    );
    const before = memberOfRow(SharingRow.parse(found.rows[0]));
    const after = memberAfter(before, change);
    await tx.query(
      `UPDATE members SET shares_check_ins = $2, shares_dry_days = $3, tell_on_check_in = $4,
              stepped_back_at = CASE WHEN NOT $5::boolean THEN NULL ELSE COALESCE(stepped_back_at, $6::timestamptz) END,
              tell_on_start = $7
        WHERE id = $1`,
      [memberId, after.switches.checkIns, after.switches.dryDays, after.switches.tellOnCheckIn, after.steppedBack, at, after.switches.tellOnStart],
    );
    if (!tellsOnStart(after)) await tx.query('DELETE FROM training_now WHERE member_id = $1', [memberId]);
    if (sharingOf(before).checkIns !== sharingOf(after).checkIns) {
      await tx.query(
        `UPDATE chat_events SET seq = ${NEXT_SEQ}
          WHERE member_id = $1 AND type IN ('check_in', 'plan', 'challenge_done', 'week_planned') AND removed_at IS NULL`,
        [memberId],
      );
    }
    if (onScoreBoardOf(before) === onScoreBoardOf(after)) return;
    await tx.query(
      `UPDATE chat_events SET seq = ${NEXT_SEQ} WHERE group_id = $1 AND type IN ('crown', 'round_up') AND removed_at IS NULL`,
      [groupId],
    );
  });
}

export async function setMuted(db: Db, memberId: string, muted: boolean): Promise<void> {
  await db.query('UPDATE members SET muted = $2 WHERE id = $1', [memberId, muted]);
}
