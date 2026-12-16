// A person's groups (docs/api.md, "More than one group"): every current membership, the one joined
// first first, and each group's mark for GET /v1/me. Every row read is checked with zod; every
// statement is parameterised.
//
// A mark is opaque: a hash of the group's id, the highest seq of its event lines (a line written,
// changed, cheered or taken back takes a new seq: chat/events-store.ts) and its room's changed
// counter (it moves on every write the server makes into the room: chat/rooms-store.ts). So it
// changes whenever the group's timeline does, costs two index reads, and says nothing of how much
// happened, in that group or any other.

import { createHash } from 'node:crypto';

import { z } from 'zod';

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
const MarkRow = z.object({ group_id: z.string(), seq: z.string(), changed: z.string() });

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

function markOf(groupId: string, seq: string, changed: string): string {
  return createHash('sha256').update(`${groupId}:${seq}:${changed}`).digest('base64url').slice(0, 22);
}

/** Each group's mark, by its id. */
export async function marksOf(db: Db, groupIds: readonly string[]): Promise<ReadonlyMap<string, string>> {
  if (groupIds.length === 0) return new Map();
  const result = await db.query(
    `SELECT g.id AS group_id,
            coalesce((SELECT max(e.seq) FROM chat_events e WHERE e.group_id = g.id), 0)::text AS seq,
            coalesce((SELECT r.changed_seq FROM group_rooms r WHERE r.group_id = g.id), 0)::text AS changed
       FROM groups g WHERE g.id = ANY($1::uuid[])`,
    [[...groupIds]],
  );
  return new Map(
    result.rows.map((row) => {
      const parsed = MarkRow.parse(row);
      return [parsed.group_id, markOf(parsed.group_id, parsed.seq, parsed.changed)] as const;
    }),
  );
}
