// Joining or starting another group carries the person's targets into it (docs/api.md, "More than
// one group"): their latest targets in any current group of theirs, kept on the new membership from
// the Monday of this week on the new group's clock, so "Your targets" is not asked again. Nothing
// else comes along: no check-in, dry answer or plan. A person who has set none yet carries none.
// Inside the transaction that makes the membership.

import type { Queryable } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import { localDateOf, mondayOf } from '../scoring/calendar.js';

export type Carry = Readonly<{ memberId: string; personId: PersonId; zone: string; at: Date }>;

export async function carryTargetsIn(tx: Queryable, carry: Carry): Promise<void> {
  await tx.query(
    `INSERT INTO member_targets (member_id, from_monday, sessions_a_week, dry, set_at)
     SELECT $1::uuid, $3::date, t.sessions_a_week, t.dry, $4::timestamptz
       FROM member_targets t JOIN members m ON m.id = t.member_id
      WHERE m.person_id = $2 AND m.left_at IS NULL AND m.id <> $1::uuid
      ORDER BY t.set_at DESC, t.from_monday DESC
      LIMIT 1`,
    [carry.memberId, carry.personId, mondayOf(localDateOf(carry.at, carry.zone)), carry.at],
  );
}
