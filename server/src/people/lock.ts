// The person's row, locked for a write that hangs off it (their dinners, their programmes), so two of
// their requests are counted one after the other. A person whose delete all took the row a moment
// before is AccountErased (401), as a later call of theirs is.

import type { Queryable } from './db.js';
import { AccountErased } from './erased.js';
import type { PersonId } from './ids.js';

export async function lockPerson(tx: Queryable, personId: PersonId): Promise<void> {
  const found = await tx.query('SELECT 1 FROM people WHERE id = $1 FOR UPDATE', [personId]);
  if (found.rows.length === 0) throw new AccountErased();
}
