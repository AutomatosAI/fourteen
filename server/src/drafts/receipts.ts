// The server's witness of a coach's draft (migrations/1797292800001_fourteen-book.sql): when a draft is
// answered, a receipt of the person, the coach, the kind and a hash of the content as the schema
// left it, and when. No word or title is kept. POST /v1/book keeps an item's `by` as a coach only when
// the content kept hashes alike to a receipt of the same person and coach from the last
// RECEIPT_KEPT_MS (routes/book.ts): `by` is a claim the server checks, never taken on trust. The
// week's dinners and a programme are kept the same way (routes/dinners.ts, routes/programmes.ts).
//
// Receipts older than that are deleted by the jobs (jobs.ts); delete all takes a person's with their
// row (ON DELETE CASCADE). Every statement is parameterised; the one row read is checked with zod.

import { z } from 'zod';

import { contentHashOf } from '../book/content.js';
import { DAY_MS } from '../chat/coach-store.js';
import type { Coach } from '../chat/coaches.js';
import type { Db } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import type { DraftContent } from './read.js';

/** How long a draft's receipt is kept: long enough to read it and save it. */
export const RECEIPT_KEPT_MS = DAY_MS;

export interface DraftReceiptStore {
  /** Keeps the receipt of a draft the coach wrote for the person. */
  keep(personId: PersonId, coach: Coach, content: DraftContent, at: Date): Promise<void>;
  /** Whether the coach wrote this content for the person in the last RECEIPT_KEPT_MS. */
  holds(personId: PersonId, coach: Coach, content: DraftContent, at: Date): Promise<boolean>;
  /** Deletes the receipts older than RECEIPT_KEPT_MS: how many. */
  deleteOld(at: Date): Promise<number>;
}

const HoldsRow = z.object({ holds: z.boolean() });

const since = (at: Date): Date => new Date(at.getTime() - RECEIPT_KEPT_MS);

export function createDraftReceiptStore(db: Db): DraftReceiptStore {
  return Object.freeze({
    keep: async (personId: PersonId, coach: Coach, content: DraftContent, at: Date): Promise<void> => {
      await db.query(
        `INSERT INTO draft_receipts (person_id, coach, kind, content_hash, made_at) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (person_id, coach, content_hash) DO UPDATE SET made_at = EXCLUDED.made_at`,
        [personId, coach, content.kind, contentHashOf(content), at],
      );
    },
    holds: async (personId: PersonId, coach: Coach, content: DraftContent, at: Date): Promise<boolean> => {
      const result = await db.query(
        `SELECT EXISTS (SELECT 1 FROM draft_receipts
          WHERE person_id = $1 AND coach = $2 AND kind = $3 AND content_hash = $4 AND made_at > $5) AS holds`,
        [personId, coach, content.kind, contentHashOf(content), since(at)],
      );
      return HoldsRow.parse(result.rows[0]).holds;
    },
    deleteOld: async (at: Date): Promise<number> => {
      const result = await db.query('DELETE FROM draft_receipts WHERE made_at <= $1 RETURNING person_id', [since(at)]);
      return result.rows.length;
    },
  });
}

/** The coach an item is kept as: `coach` when it was claimed and the server holds the receipt of that
 * coach's draft of this content for the person, else null. The claim is never refused. */
export async function provenCoachOf<C extends Coach>(
  receipts: DraftReceiptStore,
  ask: Readonly<{ personId: PersonId; coach: C; content: DraftContent; claimed: string | null; at: Date }>,
): Promise<C | null> {
  if (ask.claimed !== ask.coach) return null;
  return (await receipts.holds(ask.personId, ask.coach, ask.content, ask.at)) ? ask.coach : null;
}
