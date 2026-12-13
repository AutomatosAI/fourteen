// What the server keeps of a person's time with the coaches: no word of it.
//
// - coach_threads: which Automatos conversation carries the person's private thread with each coach.
// - turn_leases: one turn at a time for a person ('turn'), one forget-all ('forget'). A lease is a
//   row with a token and an end: taking one is one statement that inserts it, or takes over one whose
//   time has run out, so a crashed request frees it on its own and two servers never both hold it.
// - coach_turns: when each counted turn started, for the turns-a-day limit (FR-17). Rows older than a
//   day are dropped when the next turn is counted.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import type { Db } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import type { Coach } from './coaches.js';

export type LeaseKind = 'turn' | 'forget';

export type TurnsUsed = Readonly<{ count: number; oldest: Date | null }>;

export const DAY_MS = 86_400_000;

export interface CoachStore {
  chatIdOf(personId: PersonId, coach: Coach): Promise<string | null>;
  keepChatId(personId: PersonId, coach: Coach, chatId: string, at: Date): Promise<void>;
  /** A lease's token, or null when another holds it. */
  takeLease(personId: PersonId, kind: LeaseKind, at: Date, forMs: number): Promise<string | null>;
  releaseLease(personId: PersonId, kind: LeaseKind, token: string): Promise<void>;
  /** The person's counted turns in the 24 hours before `at`, and the oldest of them. */
  turnsSince(personId: PersonId, at: Date): Promise<TurnsUsed>;
  countTurn(personId: PersonId, at: Date): Promise<void>;
}

const ChatRow = z.object({ chat_id: z.string() });
const TurnsRow = z.object({ count: z.number().int(), oldest: z.date().nullable() });

async function takeLease(db: Db, personId: PersonId, kind: LeaseKind, at: Date, forMs: number): Promise<string | null> {
  const token = randomUUID();
  const taken = await db.query(
    `INSERT INTO turn_leases AS l (person_id, kind, token, expires_at) VALUES ($1, $2, $3, $4)
     ON CONFLICT (person_id, kind) DO UPDATE SET token = EXCLUDED.token, expires_at = EXCLUDED.expires_at
      WHERE l.expires_at <= $5
     RETURNING token`,
    [personId, kind, token, new Date(at.getTime() + forMs), at],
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
