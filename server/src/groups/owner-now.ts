// A group's row held for a change its owner makes to something that hangs off the group (its league, its
// goal), and who owns it under that lock.
//
// The lock is FOR NO KEY UPDATE: a leave, a join and another such change wait for it (so the owner
// read here stays the owner until the change is kept), and a line being written in the group does not.

import { z } from 'zod';

import type { Queryable } from '../people/db.js';
import type { PersonId } from '../people/ids.js';

/** A change refused because the person owns the group no longer, or is not in it. */
export type OwnerRefusalReason = 'no_group' | 'owner_only';

const RoleRow = z.object({ role: z.string() });

export async function holdGroup(tx: Queryable, groupId: string): Promise<void> {
  await tx.query('SELECT 1 FROM groups WHERE id = $1 FOR NO KEY UPDATE', [groupId]);
}

/** Under holdGroup: why the person may not change the group now, or null. */
export async function ownerRefusal(tx: Queryable, groupId: string, personId: PersonId): Promise<OwnerRefusalReason | null> {
  const found = await tx.query('SELECT role FROM members WHERE group_id = $1 AND person_id = $2 AND left_at IS NULL', [groupId, personId]);
  if (found.rows[0] === undefined) return 'no_group';
  return RoleRow.parse(found.rows[0]).role === 'owner' ? null : 'owner_only';
}
