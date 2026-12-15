// Cheers (migrations/1797292800003_fourteen-cheers-and-plans.sql): one a member a line, on a line
// about a friend. Every row read is checked with zod; every statement is parameterised.
//
// A cheer and its taking back are one transaction in the order leaving takes its locks (the group's
// lines, then the member: groups/current-member.ts), so a member who has left cheers nothing. A
// change moves the line to a new seq, so every member's next poll sees it again with its count.

import { z } from 'zod';

import { lockLines, NEXT_SEQ } from '../chat/events-store.js';
import { lockCurrent } from '../groups/current-member.js';
import type { Db } from '../people/db.js';

export interface CheerStore {
  /** Who cheered each line, oldest cheer first, by memberId. */
  cheersOn(eventIds: readonly string[]): Promise<ReadonlyMap<string, readonly string[]>>;
  /** Cheers a line of the group that has not been taken back: whether it changed anything. Throws
   * MembershipEnded when the member has left. */
  cheer(groupId: string, lineId: string, memberId: string, at: Date): Promise<boolean>;
  /** Takes the member's cheer of the line back: whether there was one. */
  uncheer(groupId: string, lineId: string, memberId: string): Promise<boolean>;
}

const CheerRow = z.object({ event_id: z.string(), member_id: z.string() });

async function cheersOn(db: Db, eventIds: readonly string[]): Promise<ReadonlyMap<string, readonly string[]>> {
  if (eventIds.length === 0) return new Map();
  const result = await db.query(
    'SELECT event_id, member_id FROM cheers WHERE event_id = ANY($1::uuid[]) ORDER BY cheered_at, member_id',
    [[...eventIds]],
  );
  const rows = result.rows.map((row) => CheerRow.parse(row));
  return new Map(eventIds.map((id) => [id, rows.filter((row) => row.event_id === id).map((row) => row.member_id)]));
}

async function bump(db: Pick<Db, 'query'>, lineId: string): Promise<void> {
  await db.query(`UPDATE chat_events SET seq = ${NEXT_SEQ} WHERE id = $1`, [lineId]);
}

async function cheer(db: Db, groupId: string, lineId: string, memberId: string, at: Date): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockLines(tx, groupId);
    await lockCurrent(tx, memberId);
    const added = await tx.query(
      `INSERT INTO cheers (event_id, member_id, cheered_at)
       SELECT id, $2, $3 FROM chat_events WHERE id = $1 AND group_id = $4 AND removed_at IS NULL
       ON CONFLICT (event_id, member_id) DO NOTHING RETURNING event_id`,
      [lineId, memberId, at, groupId],
    );
    if (added.rows.length === 0) return false;
    await bump(tx, lineId);
    return true;
  });
}

async function uncheer(db: Db, groupId: string, lineId: string, memberId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockLines(tx, groupId);
    const taken = await tx.query('DELETE FROM cheers WHERE event_id = $1 AND member_id = $2 RETURNING event_id', [lineId, memberId]);
    if (taken.rows.length === 0) return false;
    await bump(tx, lineId);
    return true;
  });
}

export function createCheerStore(db: Db): CheerStore {
  return Object.freeze({
    cheersOn: (eventIds: readonly string[]) => cheersOn(db, eventIds),
    cheer: (groupId: string, lineId: string, memberId: string, at: Date) => cheer(db, groupId, lineId, memberId, at),
    uncheer: (groupId: string, lineId: string, memberId: string) => uncheer(db, groupId, lineId, memberId),
  });
}
