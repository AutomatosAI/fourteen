// The chat line of dinners that go with a membership (docs/api.md, "Leaving a group"). Leaving takes
// back the member's own lines; dinners the owner put in the place of another's keep the first sharer's
// line, which names someone else, so it is taken back here before the dinners themselves go.

import { NEXT_SEQ } from '../chat/events-store.js';
import type { Queryable } from '../people/db.js';

/** In the leave's transaction, before the membership's rows are deleted. */
export async function takeBackLinesOfDinners(tx: Queryable, memberId: string, groupId: string, at: Date): Promise<void> {
  await tx.query(
    `UPDATE chat_events SET removed_at = $3, seq = ${NEXT_SEQ}
      WHERE group_id = $2 AND type = 'dinners_shared' AND removed_at IS NULL
        AND week_monday IN (SELECT week_monday FROM group_dinners WHERE member_id = $1)`,
    [memberId, groupId, at],
  );
}
