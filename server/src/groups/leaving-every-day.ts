// What leaving a group (and the owner removing a member, and delete all, which ends a membership the
// same way) does to PRD-002's records, inside leaving's transaction and under its locks (the group,
// its lines, the member: groups/leaving.ts):
//
// - the member's items leave this group's book (book_shares; copies others saved stay, with no name
//   on them, and the item stays shared in the person's other groups), and their `book` lines in this
//   group are taken back with no title;
// - the member's cheers go, and each line they cheered moves to a new seq, so a poll sees its count
//   change; the cheers on the member's own lines go with those lines.
//
// Their plan, book and challenge-done lines are taken back with their other lines (groups/leaving.ts).

import { z } from 'zod';

import { takeBookLineBack } from '../book/store.js';
import { NEXT_SEQ } from '../chat/events-store.js';
import type { Queryable } from '../people/db.js';

const UnsharedRow = z.object({ item_id: z.string(), group_id: z.string() });

export async function endEveryDayIn(tx: Queryable, memberId: string, at: Date): Promise<void> {
  const unshared = await tx.query(
    `DELETE FROM book_shares s USING members m WHERE s.member_id = $1 AND m.id = s.member_id
     RETURNING s.item_id, m.group_id`,
    [memberId],
  );
  for (const row of unshared.rows) {
    const { item_id: itemId, group_id: groupId } = UnsharedRow.parse(row);
    await takeBookLineBack(tx, itemId, at, groupId);
  }
  await tx.query(
    `UPDATE chat_events SET seq = ${NEXT_SEQ}
      WHERE id IN (SELECT event_id FROM cheers WHERE member_id = $1) AND removed_at IS NULL`,
    [memberId],
  );
  await tx.query('DELETE FROM cheers WHERE member_id = $1', [memberId]);
  await tx.query('DELETE FROM cheers WHERE event_id IN (SELECT id FROM chat_events WHERE member_id = $1)', [memberId]);
}
