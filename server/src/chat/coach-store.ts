// What the server keeps of a person's time with the coaches: no word of it.
//
// - coach_threads: which Automatos conversation carries the person's private thread with each coach.
// - turn_leases: one turn at a time for a person ('turn'), one forget-all ('forget'), one consent
//   record in Automatos ('consent'). A lease is a row with a token and an end: taking one is one
//   statement that inserts it, or takes over one whose time has run out, so a crashed request frees
//   it on its own and two servers never both hold it. It is never taken once the person's delete
//   all has begun: the statement holds the person's row (FOR SHARE) while it reads the mark, and the
//   mark is written under that row's lock (people/erase-store.ts `begin`), so a lease and the mark
//   are always ordered, and delete all's Automatos step waits for every lease (people/erase.ts).
// - request_marks: the same for a request that may run beside others of the person's (a group post
//   with no coach), so it is not one at a time: one row a request, taken under the same rule (never
//   once delete all has begun), deleted when the request ends, of no weight once it runs out.
// - coach_turns: when each counted turn started, for the turns-a-day limit (FR-17). Rows older than a
//   day are dropped when the next turn is counted.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import type { Db } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import type { Coach } from './coaches.js';

export type LeaseKind = 'turn' | 'forget' | 'consent';

export type TurnsUsed = Readonly<{ count: number; oldest: Date | null }>;

export const DAY_MS = 86_400_000;

export interface CoachStore {
  chatIdOf(personId: PersonId, coach: Coach): Promise<string | null>;
  keepChatId(personId: PersonId, coach: Coach, chatId: string, at: Date): Promise<void>;
  /** A lease's token, or null when another holds it or the person's delete all has begun. */
  takeLease(personId: PersonId, kind: LeaseKind, at: Date, forMs: number): Promise<string | null>;
  /** A mark of one request in flight (many may be held at once): its token, or null when the
   * person's delete all has begun (or their row has gone). */
  markRequest(personId: PersonId, at: Date, forMs: number): Promise<string | null>;
  unmarkRequest(personId: PersonId, token: string): Promise<void>;
  /** Whether the person's delete all has begun (or their row has gone). */
  erasing(personId: PersonId): Promise<boolean>;
  releaseLease(personId: PersonId, kind: LeaseKind, token: string): Promise<void>;
  /** The person's counted turns in the 24 hours before `at`, and the oldest of them. */
  turnsSince(personId: PersonId, at: Date): Promise<TurnsUsed>;
  countTurn(personId: PersonId, at: Date): Promise<void>;
}

const ChatRow = z.object({ chat_id: z.string() });
const ErasingRow = z.object({ erasing: z.boolean() });
const TurnsRow = z.object({ count: z.number().int(), oldest: z.date().nullable() });

async function takeLease(db: Db, personId: PersonId, kind: LeaseKind, at: Date, forMs: number): Promise<string | null> {
  const token = randomUUID();
  const taken = await db.query(
    `WITH person AS (SELECT id FROM people WHERE id = $1 AND erasing_at IS NULL FOR SHARE)
     INSERT INTO turn_leases AS l (person_id, kind, token, expires_at)
     SELECT person.id, $2::text, $3::uuid, $4::timestamptz FROM person
     ON CONFLICT (person_id, kind) DO UPDATE SET token = EXCLUDED.token, expires_at = EXCLUDED.expires_at
      WHERE l.expires_at <= $5
     RETURNING token`,
    [personId, kind, token, new Date(at.getTime() + forMs), at],
  );
  return taken.rows.length > 0 ? token : null;
}

async function markRequest(db: Db, personId: PersonId, at: Date, forMs: number): Promise<string | null> {
  await db.query('DELETE FROM request_marks WHERE person_id = $1 AND expires_at <= $2', [personId, at]);
  const token = randomUUID();
  const taken = await db.query(
    `WITH person AS (SELECT id FROM people WHERE id = $1 AND erasing_at IS NULL FOR SHARE)
     INSERT INTO request_marks (token, person_id, expires_at)
     SELECT $2::uuid, person.id, $3::timestamptz FROM person
     RETURNING token`,
    [personId, token, new Date(at.getTime() + forMs)],
  );
  return taken.rows.length > 0 ? token : null;
}

async function turnsSince(db: Db, personId: PersonId, at: Date): Promise<TurnsUsed> {
  const result = await db.query(
    `SELECT count(*)::int AS count, min(started_at) AS oldest FROM coach_turns
      WHERE person_id = $1 AND started_at > $2`,
    [personId, new Date(at.getTime() - DAY_MS)],
  );
  return TurnsRow.parse(result.rows[0]);
}

export function createCoachStore(db: Db): CoachStore {
  return Object.freeze({
    chatIdOf: async (personId: PersonId, coach: Coach): Promise<string | null> => {
      const result = await db.query('SELECT chat_id FROM coach_threads WHERE person_id = $1 AND coach = $2', [personId, coach]);
      const [row] = result.rows;
      return row === undefined ? null : ChatRow.parse(row).chat_id;
    },
    keepChatId: async (personId: PersonId, coach: Coach, chatId: string, at: Date): Promise<void> => {
      await db.query(
        `INSERT INTO coach_threads (person_id, coach, chat_id, updated_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT (person_id, coach) DO UPDATE SET chat_id = EXCLUDED.chat_id, updated_at = EXCLUDED.updated_at`,
        [personId, coach, chatId, at],
      );
    },
    takeLease: (personId: PersonId, kind: LeaseKind, at: Date, forMs: number) => takeLease(db, personId, kind, at, forMs),
    markRequest: (personId: PersonId, at: Date, forMs: number) => markRequest(db, personId, at, forMs),
    unmarkRequest: async (personId: PersonId, token: string): Promise<void> => {
      await db.query('DELETE FROM request_marks WHERE person_id = $1 AND token = $2', [personId, token]);
    },
    erasing: async (personId: PersonId): Promise<boolean> => {
      const result = await db.query(
        'SELECT NOT EXISTS (SELECT 1 FROM people WHERE id = $1 AND erasing_at IS NULL) AS erasing',
        [personId],
      );
      return ErasingRow.parse(result.rows[0]).erasing;
    },
    releaseLease: async (personId: PersonId, kind: LeaseKind, token: string): Promise<void> => {
      await db.query('DELETE FROM turn_leases WHERE person_id = $1 AND kind = $2 AND token = $3', [personId, kind, token]);
    },
    turnsSince: (personId: PersonId, at: Date) => turnsSince(db, personId, at),
    countTurn: async (personId: PersonId, at: Date): Promise<void> => {
      await db.query('DELETE FROM coach_turns WHERE person_id = $1 AND started_at <= $2', [
        personId,
        new Date(at.getTime() - DAY_MS),
      ]);
      await db.query('INSERT INTO coach_turns (person_id, started_at) VALUES ($1, $2)', [personId, at]);
    },
  });
}
