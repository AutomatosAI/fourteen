// The calls to a group's room in Automatos the server still owes (rooms_owed), so none is forgotten
// when Automatos is down at the moment it is owed (docs/api.md, "Leaving a group"):
// - 'delete': the group has gone with its last member, and its room must go with it;
// - 'sync':   a member left or was removed, and the room must be put in step with the group.
// A row is written in the same transaction as the change that makes the call owed (`oweIn`), and
// deleted once Automatos has taken the call (or answered that the room is gone). The jobs claim the
// due rows in one statement that counts the try and moves the next one on, further each time up
// to OWED_RETRY_MAX_MS, so two servers never both try one at once. No person id and no name.

import { z } from 'zod';

import type { Db, Queryable } from '../people/db.js';

export type OwedKind = 'delete' | 'sync';

export type Owed = Readonly<{
  roomId: string;
  kind: OwedKind;
  /** The group, for a 'sync'; null for a 'delete' (the group has gone). */
  groupId: string | null;
  owedSince: Date;
  warnedAt: Date | null;
}>;

/** The first try is the route's own, after its answer; the jobs' first is this long after it. */
export const OWED_FIRST_RETRY_MS = 60_000;
/** Each try after that waits twice as long as the one before, up to this. */
export const OWED_RETRY_MAX_MS = 60 * 60_000;
/** The doubling stops here (2^12 minutes is well past the cap). */
const MAX_DOUBLINGS = 12;

export interface RoomsOwedStore {
  /** The owed calls due at `at`, at most `limit`, each claimed for this try. */
  claimDue(at: Date, limit: number): Promise<Owed[]>;
  /** Automatos has taken the call: the row goes. */
  done(roomId: string, kind: OwedKind): Promise<void>;
  /** The overdue call was logged as an error at `at`. */
  warned(roomId: string, kind: OwedKind, at: Date): Promise<void>;
}

const OwedRow = z.object({
  room_id: z.string(),
  kind: z.enum(['delete', 'sync']),
  group_id: z.string().nullable(),
  owed_since: z.date(),
  warned_at: z.date().nullable(),
});

/** In the transaction that makes it owed: the call is owed from `at` (once: a second is the same). */
export async function oweIn(
  tx: Queryable,
  owed: Readonly<{ roomId: string; kind: OwedKind; groupId: string | null; at: Date }>,
): Promise<void> {
  await tx.query(
    `INSERT INTO rooms_owed (room_id, kind, group_id, owed_since, next_try_at) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (room_id, kind) DO NOTHING`,
    [owed.roomId, owed.kind, owed.groupId, owed.at, new Date(owed.at.getTime() + OWED_FIRST_RETRY_MS)],
  );
}

async function claimDue(db: Db, at: Date, limit: number): Promise<Owed[]> {
  const result = await db.query(
    `UPDATE rooms_owed SET tries = tries + 1,
            next_try_at = $1::timestamptz
              + least($3::double precision * power(2, least(tries, $5::int)), $4::double precision) * interval '1 millisecond'
      WHERE (room_id, kind) IN (SELECT room_id, kind FROM rooms_owed WHERE next_try_at <= $1
                                 ORDER BY next_try_at LIMIT $2 FOR UPDATE SKIP LOCKED)
     RETURNING room_id, kind, group_id, owed_since, warned_at`,
    [at, limit, OWED_FIRST_RETRY_MS, OWED_RETRY_MAX_MS, MAX_DOUBLINGS],
  );
  return result.rows.map((row) => {
    const parsed = OwedRow.parse(row);
    return {
      roomId: parsed.room_id,
      kind: parsed.kind,
      groupId: parsed.group_id,
      owedSince: parsed.owed_since,
      warnedAt: parsed.warned_at,
    };
  });
}

export function createRoomsOwedStore(db: Db): RoomsOwedStore {
  return Object.freeze({
    claimDue: (at: Date, limit: number) => claimDue(db, at, limit),
    done: async (roomId: string, kind: OwedKind): Promise<void> => {
      await db.query('DELETE FROM rooms_owed WHERE room_id = $1 AND kind = $2', [roomId, kind]);
    },
    warned: async (roomId: string, kind: OwedKind, at: Date): Promise<void> => {
      await db.query('UPDATE rooms_owed SET warned_at = $3 WHERE room_id = $1 AND kind = $2', [roomId, kind, at]);
    },
  });
}
