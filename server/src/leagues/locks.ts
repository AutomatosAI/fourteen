// What a change to a league locks, in one order, so two changes never wait on each other in a circle:
//
// 1. the league's row (FOR UPDATE), so its teams are counted and changed one at a time: two owners
//    after the last place, or a leave and a removal;
// 2. the groups' rows in id order: the group the change is made for (groups/owner-now.ts), so its
//    owner and its place in a league cannot change under it; the others, FOR KEY SHARE, so none is
//    deleted halfway. Neither stops a line being written in those groups;
// 3. the lines of the groups that are written in (chat/events-store.ts lockLines), in id order.
//
// Leaving a group takes its own group's row and lines and never a league's row, so it never waits on
// one. What was read before the locks is read again after them.

import { lockLines } from '../chat/events-store.js';
import { holdGroup, ownerRefusal } from '../groups/owner-now.js';
import type { Queryable } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import { LeagueRefusal } from './refusal.js';

/** Who changes a league, for which of their groups, and when. */
export type Asker = Readonly<{ groupId: string; personId: PersonId; at: Date }>;

const inIdOrder = (ids: readonly string[]): string[] => [...new Set(ids)].sort();

/** The groups' rows, the asker's own for a change and the rest held against a delete. */
export async function lockGroups(tx: Queryable, own: string | null, others: readonly string[]): Promise<void> {
  for (const id of inIdOrder(own === null ? others : [own, ...others])) {
    if (id === own) await holdGroup(tx, id);
    else await tx.query('SELECT 1 FROM groups WHERE id = $1 FOR KEY SHARE', [id]);
  }
}

export async function lockEveryLine(tx: Queryable, groupIds: readonly string[]): Promise<void> {
  for (const id of inIdOrder(groupIds)) await lockLines(tx, id);
}

/** Under the group's lock: the asker owns it now, or the change is refused. */
export async function ownsNow(tx: Queryable, { groupId, personId }: Asker): Promise<void> {
  const reason = await ownerRefusal(tx, groupId, personId);
  if (reason !== null) throw new LeagueRefusal(reason);
}
