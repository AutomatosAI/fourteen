// The dinners a person kept for a week (migrations/1797724800003_fourteen-dinners-and-programmes.sql),
// one row a person a week. Every row read is checked with zod, its content with the dinners' own
// schema (one it cannot read is as none kept); every statement is parameterised.
//
// Keeping the week again takes the place of what was there, in one statement. The same dinners kept
// again (a second tap, another phone, a day after the draft's receipt has gone) stay Chef's if they
// were: what a model wrote keeps saying so. Any edit is judged afresh.
//
// They go 14 days after their week (the jobs), or with the person (ON DELETE CASCADE). Leaving a group
// leaves them.
//
// `group` is what a group's members see of a week one of them shared (group-store.ts): a copy, with
// its own life.

import { z } from 'zod';

import type { Db } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import { lockPerson } from '../people/lock.js';
import { addDays } from '../scoring/calendar.js';
import { dinnersDraft, type Dinners } from './content.js';
import { createGroupDinnerStore, type GroupDinnerStore } from './group-store.js';

/** Kept this many days after the week's Sunday. */
export const DINNERS_KEPT_DAYS = 14;
const DAYS_TO_SUNDAY = 6;

export type DinnerWeek = Readonly<{ content: Dinners; by: 'chef' | null }>;

export interface DinnerStore {
  readonly group: GroupDinnerStore;
  /** Keeps the week's dinners in place of any there: as kept. */
  keep(ask: Readonly<{ personId: PersonId; week: string; content: Dinners; by: 'chef' | null; at: Date }>): Promise<DinnerWeek>;
  weekOf(personId: PersonId, week: string): Promise<DinnerWeek | null>;
  remove(personId: PersonId, week: string): Promise<void>;
  /** Deletes the dinners of the weeks that ended more than DINNERS_KEPT_DAYS before `today`: how many. */
  deleteOld(today: string): Promise<number>;
}

const WeekRow = z.object({ content: z.unknown(), written_by: z.enum(['chef']).nullable() });

function weekOfRow(row: unknown): DinnerWeek | null {
  const parsed = WeekRow.parse(row);
  const content = dinnersDraft.safeParse(parsed.content);
  return content.success ? { content: content.data, by: parsed.written_by } : null;
}

const KEEP = `INSERT INTO dinner_weeks (person_id, week_monday, content, written_by, kept_at) VALUES ($1, $2, $3::jsonb, $4, $5)
  ON CONFLICT (person_id, week_monday) DO UPDATE
     SET written_by = CASE WHEN dinner_weeks.content = EXCLUDED.content
                           THEN coalesce(EXCLUDED.written_by, dinner_weeks.written_by) ELSE EXCLUDED.written_by END,
         content = EXCLUDED.content, kept_at = EXCLUDED.kept_at
  RETURNING written_by`;
const KeptRow = WeekRow.pick({ written_by: true });

export function createDinnerStore(db: Db): DinnerStore {
  return Object.freeze({
    group: createGroupDinnerStore(db),
    keep: (ask: Parameters<DinnerStore['keep']>[0]): Promise<DinnerWeek> =>
      db.transaction(async (tx) => {
        await lockPerson(tx, ask.personId);
        const kept = await tx.query(KEEP, [ask.personId, ask.week, JSON.stringify(ask.content), ask.by, ask.at]);
        return { content: ask.content, by: KeptRow.parse(kept.rows[0]).written_by };
      }),
    weekOf: async (personId: PersonId, week: string): Promise<DinnerWeek | null> => {
      const found = await db.query('SELECT content, written_by FROM dinner_weeks WHERE person_id = $1 AND week_monday = $2', [personId, week]);
      return found.rows[0] === undefined ? null : weekOfRow(found.rows[0]);
    },
    remove: async (personId: PersonId, week: string): Promise<void> => {
      await db.query('DELETE FROM dinner_weeks WHERE person_id = $1 AND week_monday = $2', [personId, week]);
    },
    deleteOld: async (today: string): Promise<number> => {
      const before = addDays(today, -(DAYS_TO_SUNDAY + DINNERS_KEPT_DAYS));
      const deleted = await db.query('DELETE FROM dinner_weeks WHERE week_monday < $1 RETURNING person_id', [before]);
      return deleted.rows.length;
    },
  });
}
