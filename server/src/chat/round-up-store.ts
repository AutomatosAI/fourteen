// What the Sunday round-up keeps (round_up_asks): the ask to Auto for a week's words, tried at most
// twice. A week's claim is its round_up line (events-store.ts): the first job to write it owns the
// week. An ask is claimed by one statement that counts the try and moves the next one 30 minutes on,
// so two jobs racing for it never both send it.

import { z } from 'zod';

import { GATE_CONSENT_VERSIONS } from '../consent/store.js';
import type { Db } from '../people/db.js';
import { isPersonId, type PersonId } from '../people/ids.js';

/** An ask is tried at most this many times, this far apart. */
export const ROUND_UP_TRIES = 2;
export const ROUND_UP_RETRY_MS = 30 * 60_000;

/** `weekMonday` is the week's first day in its season (the column keeps its first name). */
export type Ask = Readonly<{ groupId: string; weekMonday: string; attempt: number }>;

export interface RoundUpStore {
  /** Groups with a season on around `at` (from a day before it starts to two days after it ends):
   * the candidates; each job then reads the group's own seasons on its own clock. */
  groupsAround(at: Date): Promise<string[]>;
  /** The group's current members who have agreed to a wording the gate takes, in both places. */
  agreedIn(groupId: string): Promise<ReadonlySet<PersonId>>;
  openAsk(groupId: string, weekMonday: string, at: Date): Promise<void>;
  /** The asks due at `at`, each claimed for this try. */
  claimAsks(at: Date): Promise<Ask[]>;
  askDone(groupId: string, weekMonday: string, messageId: string, at: Date): Promise<void>;
}

const GroupRow = z.object({ id: z.string() });
const PersonRow = z.object({ person_id: z.string().refine(isPersonId) });
const AskRow = z.object({ group_id: z.string(), week_monday: z.string(), attempts: z.number().int() });

const DAY_MS = 86_400_000;
const ISO_DATE = 10;
const dateOf = (at: Date, days: number): string => new Date(at.getTime() + days * DAY_MS).toISOString().slice(0, ISO_DATE);

export function createRoundUpStore(db: Db): RoundUpStore {
  return Object.freeze({
    groupsAround: async (at: Date): Promise<string[]> => {
      const result = await db.query(
        `SELECT DISTINCT s.group_id AS id FROM seasons s
          WHERE s.starts_on <= $1::date AND s.ends_on >= $2::date ORDER BY id`,
        [dateOf(at, 1), dateOf(at, -2)],
      );
      return result.rows.map((row) => GroupRow.parse(row).id);
    },
    agreedIn: async (groupId: string): Promise<ReadonlySet<PersonId>> => {
      const result = await db.query(
        `SELECT m.person_id FROM members m
           JOIN consents c ON c.person_id = m.person_id AND c.version = ANY($2::text[]) AND c.automatos_recorded_at IS NOT NULL
          WHERE m.group_id = $1 AND m.left_at IS NULL`,
        [groupId, [...GATE_CONSENT_VERSIONS]],
      );
      return new Set(result.rows.map((row) => PersonRow.parse(row).person_id));
    },
    openAsk: async (groupId: string, weekMonday: string, at: Date): Promise<void> => {
      await db.query(
        `INSERT INTO round_up_asks (group_id, week_monday, next_try_at) VALUES ($1, $2, $3)
         ON CONFLICT (group_id, week_monday) DO NOTHING`,
        [groupId, weekMonday, at],
      );
    },
    claimAsks: async (at: Date): Promise<Ask[]> => {
      const result = await db.query(
        `UPDATE round_up_asks SET attempts = attempts + 1, next_try_at = $2
          WHERE attempts < $3 AND done_at IS NULL AND next_try_at <= $1
         RETURNING group_id, week_monday::text AS week_monday, attempts`,
        [at, new Date(at.getTime() + ROUND_UP_RETRY_MS), ROUND_UP_TRIES],
      );
      return result.rows.map((row) => {
        const parsed = AskRow.parse(row);
        return { groupId: parsed.group_id, weekMonday: parsed.week_monday, attempt: parsed.attempts };
      });
    },
    askDone: async (groupId: string, weekMonday: string, messageId: string, at: Date): Promise<void> => {
      await db.query('UPDATE round_up_asks SET done_at = $3, message_id = $4 WHERE group_id = $1 AND week_monday = $2', [
        groupId,
        weekMonday,
        at,
        messageId,
      ]);
    },
  });
}
