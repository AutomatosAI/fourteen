// A person's groups (docs/api.md, "More than one group"): every current membership, the one joined
// first first, and each group's mark for GET /v1/me. Every row read is checked with zod; every
// statement is parameterised.
//
// A mark is opaque: a hash of the group's id, the id of its newest event line that another member's
// doing put there and the caller may see, and its room's changed counter (it moves on every write
// the server makes into the room: chat/rooms-store.ts). So it changes when something new shows to
// the caller, and not for what they did themselves in all their groups at once (a check-in), nor
// for a member whose training the group does not see: a dot then would tell the others when someone
// who keeps it private, or has stepped back, trained (chat_line_shown, migrations'
// fourteen-live, which the live stream's triggers read too). A line a block hides from the caller
// (chat/visible.ts seenAs) is passed over too, and so is a `together` line the caller is not shown
// (fewer than two people they may see in it, or a workout of someone apart from them). It says nothing of how much happened.

import { createHash } from 'node:crypto';

import { z } from 'zod';

import { TOGETHER_FEWEST } from '../chat/shared-data.js';
import type { Db } from '../people/db.js';
import type { PersonId } from '../people/ids.js';

export type Role = 'owner' | 'member';

/** One of the person's current memberships. */
export type Membership = Readonly<{ groupId: string; name: string; role: Role; memberId: string; joinedAt: Date }>;

/** The one order a person's groups are listed and chosen in: joined first, first. */
export const PERSON_GROUP_ORDER = 'm.joined_at, m.id';

/** At most this many current groups a person (members_person_cap holds it too). */
export const PERSON_MAX_GROUPS = 5;

const MembershipRow = z.object({
  group_id: z.string(),
  name: z.string(),
  role: z.enum(['owner', 'member']),
  member_id: z.string(),
  joined_at: z.date(),
});
/** The members `m` of a line `e` whom a block keeps apart from the person $2. */
const APART = `EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = $2 AND b.blocked_id = m.person_id) OR (b.blocked_id = $2 AND b.blocker_id = m.person_id))`;

/** Whether the person $2 is shown a `together` line `e`: chat/visible.ts togetherSeenAs, in SQL. */
const TOGETHER_SEEN = `(
  NOT EXISTS (SELECT 1 FROM members m WHERE m.id::text = e.data ->> 'wordsBy' AND ${APART})
  AND (SELECT count(*) FROM members m
        WHERE m.id::text IN (SELECT jsonb_array_elements_text(e.data -> 'people')) AND NOT ${APART}
          AND (m.person_id = $2 OR m.left_at IS NOT NULL OR (m.shares_check_ins AND m.stepped_back_at IS NULL))) >= ${TOGETHER_FEWEST})`;

const MarkRow = z.object({ group_id: z.string(), line: z.string(), changed: z.string() });

export async function membershipsOf(db: Db, personId: PersonId): Promise<Membership[]> {
  const result = await db.query(
    `SELECT m.group_id, g.name, m.role, m.id AS member_id, m.joined_at
       FROM members m JOIN groups g ON g.id = m.group_id
      WHERE m.person_id = $1 AND m.left_at IS NULL
      ORDER BY ${PERSON_GROUP_ORDER}`,
    [personId],
  );
  return result.rows.map((row) => {
    const parsed = MembershipRow.parse(row);
    return { groupId: parsed.group_id, name: parsed.name, role: parsed.role, memberId: parsed.member_id, joinedAt: parsed.joined_at };
  });
}

function markOf(groupId: string, line: string, changed: string): string {
  return createHash('sha256').update(`${groupId}:${line}:${changed}`).digest('base64url').slice(0, 22);
}

/** Each group's mark for the person, by the group's id. */
export async function marksOf(db: Db, personId: PersonId, groupIds: readonly string[]): Promise<ReadonlyMap<string, string>> {
  if (groupIds.length === 0) return new Map();
  const result = await db.query(
    `SELECT g.id AS group_id,
            coalesce((SELECT e.id::text FROM chat_events e
                       WHERE e.group_id = g.id AND e.removed_at IS NULL AND chat_line_shown(e.type, e.member_id)
                         AND (e.type <> 'together' OR ${TOGETHER_SEEN})
                         AND NOT EXISTS (SELECT 1 FROM members m WHERE m.id = e.member_id AND (m.person_id = $2
                               OR EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = $2 AND b.blocked_id = m.person_id)
                               OR (e.type IN ('book', 'plan', 'challenge_done', 'week_planned', 'big_night', 'dinners_shared')
                                   AND EXISTS (SELECT 1 FROM blocks b WHERE b.blocker_id = m.person_id AND b.blocked_id = $2))))
                       ORDER BY e.created_at DESC, e.id DESC LIMIT 1), '') AS line,
            coalesce((SELECT r.changed_seq FROM group_rooms r WHERE r.group_id = g.id), 0)::text AS changed
       FROM groups g WHERE g.id = ANY($1::uuid[])`,
    [[...groupIds], personId],
  );
  return new Map(
    result.rows.map((row) => {
      const parsed = MarkRow.parse(row);
      return [parsed.group_id, markOf(parsed.group_id, parsed.line, parsed.changed)] as const;
    }),
  );
}
