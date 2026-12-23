// Reports (docs/api.md, "Report"): who reported what, the item's author and its words as they stood,
// the reason, the note and the time. A coach's private reply keeps no words: Automatos holds the
// report of it, and the row here keeps Automatos's answer. The reporter and the author are set to
// null when they delete their data; the words stay until the report's own time is up
// (REPORT_RETENTION_DAYS). Every row read is checked with zod; every statement is parameterised.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import type { Coach } from '../chat/coaches.js';
import type { Db, Queryable } from '../people/db.js';
import type { PersonId } from '../people/ids.js';

export const REPORT_REASONS = ['harmful', 'offensive', 'inaccurate', 'privacy', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type ReportTarget = 'message' | 'event' | 'private_reply' | 'book' | 'team' | 'library' | 'together' | 'dinners';

export type NewReport = Readonly<{
  reporter: PersonId;
  groupId: string | null;
  target: ReportTarget;
  targetId: string;
  authorPersonId: string | null;
  authorCoach: Coach | null;
  words: string | null;
  reason: ReportReason;
  note: string | null;
  automatosStatus: 'received' | 'already_received' | null;
  at: Date;
}>;

export type Kept = Readonly<{ reportId: string; created: boolean }>;

/** Work kept with a new report, in its transaction (a reported picture's copy): none for a repeat. */
export type WithReport = (tx: Queryable, reportId: string) => Promise<void>;

export interface ReportStore {
  /** The person's earlier report of this item, if any. */
  existing(reporter: PersonId, target: ReportTarget, targetId: string): Promise<string | null>;
  /** Keeps a report: created (with `alongside` in the same transaction), or the person's earlier one. */
  add(report: NewReport, alongside?: WithReport): Promise<Kept>;
  /** When the person's reports since `since` were made, oldest first. */
  madeSince(reporter: PersonId, since: Date): Promise<Date[]>;
  /** Deletes the reports made before `before`; how many. */
  deleteBefore(before: Date): Promise<number>;
}

/** The longest words a report keeps (a message is at most 2,000 characters). */
export const REPORT_WORDS_MAX = 4000;

const IdRow = z.object({ id: z.string() });
const TimeRow = z.object({ reported_at: z.date() });

async function existing(db: Db, reporter: PersonId, target: ReportTarget, targetId: string): Promise<string | null> {
  const result = await db.query('SELECT id FROM reports WHERE reporter_id = $1 AND target = $2 AND target_id = $3', [
    reporter,
    target,
    targetId,
  ]);
  const [row] = result.rows;
  return row === undefined ? null : IdRow.parse(row).id;
}

async function insert(tx: Queryable, report: NewReport): Promise<string | null> {
  const inserted = await tx.query(
    `INSERT INTO reports (id, reporter_id, group_id, target, target_id, author_person_id, author_coach, words, reason, note,
                          automatos_status, reported_at)
     VALUES ($1, $2, $3, $4, $5, (SELECT id FROM people WHERE id = $6), $7, $8, $9, $10, $11, $12)
     ON CONFLICT (reporter_id, target, target_id) WHERE reporter_id IS NOT NULL DO NOTHING
     RETURNING id`,
    [
      randomUUID(),
      report.reporter,
      report.groupId,
      report.target,
      report.targetId,
      report.authorPersonId,
      report.authorCoach,
      report.words === null ? null : report.words.slice(0, REPORT_WORDS_MAX),
      report.reason,
      report.note,
      report.automatosStatus,
      report.at,
    ],
  );
  const [row] = inserted.rows;
  return row === undefined ? null : IdRow.parse(row).id;
}

async function add(db: Db, report: NewReport, alongside?: WithReport): Promise<Kept> {
  const made = await db.transaction(async (tx) => {
    const reportId = await insert(tx, report);
    if (reportId !== null && alongside !== undefined) await alongside(tx, reportId);
    return reportId;
  });
  if (made !== null) return { reportId: made, created: true };
  const earlier = await existing(db, report.reporter, report.target, report.targetId);
  if (earlier === null) throw new Error('A report refused as a repeat could not be read back.');
  return { reportId: earlier, created: false };
}

export function createReportStore(db: Db): ReportStore {
  return Object.freeze({
    existing: (reporter: PersonId, target: ReportTarget, targetId: string) => existing(db, reporter, target, targetId),
    add: (report: NewReport, alongside?: WithReport) => add(db, report, alongside),
    madeSince: async (reporter: PersonId, since: Date): Promise<Date[]> => {
      const result = await db.query(
        'SELECT reported_at FROM reports WHERE reporter_id = $1 AND reported_at > $2 ORDER BY reported_at',
        [reporter, since],
      );
      return result.rows.map((row) => TimeRow.parse(row).reported_at);
    },
    deleteBefore: async (before: Date): Promise<number> => {
      const result = await db.query('DELETE FROM reports WHERE reported_at < $1 RETURNING id', [before]);
      return result.rows.length;
    },
  });
}
