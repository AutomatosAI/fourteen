// The programmes a person kept (migrations/1797724800003_fourteen-dinners-and-programmes.sql), at most
// PROGRAMMES_MAX. Every row read is checked with zod, its content with the programmes' own schema (one
// it cannot read is left out); every statement is parameterised.
//
// Keeping one takes the person's row lock, so two requests at once are counted one after the other and
// never make a sixth. The same programme kept again (a second tap, another phone) is the one there
// already, whatever the count: no second copy, and its coach's name stays.
//
// They go when the person deletes one, or with the person (ON DELETE CASCADE). Leaving a group leaves
// them.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import type { Db, Queryable } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import { lockPerson } from '../people/lock.js';
import { programmeDraft, type Programme } from './content.js';

export const PROGRAMMES_MAX = 5;

export type ProgrammeItem = Readonly<{ id: string; content: Programme; by: 'trainer' | null; createdAt: Date }>;
export type ProgrammeKept = Readonly<{ kind: 'kept' | 'again'; item: ProgrammeItem }> | Readonly<{ kind: 'full' }>;

export interface ProgrammeStore {
  /** The person's programmes, newest first. */
  mine(personId: PersonId): Promise<ProgrammeItem[]>;
  keep(ask: Readonly<{ personId: PersonId; content: Programme; by: 'trainer' | null; at: Date }>): Promise<ProgrammeKept>;
  remove(personId: PersonId, id: string): Promise<void>;
}

const COLUMNS = 'id::text AS id, content, written_by, created_at';
const ItemRow = z.object({ id: z.string(), content: z.unknown(), written_by: z.enum(['trainer']).nullable(), created_at: z.date() });
const CountRow = z.object({ count: z.number().int() });

function itemOfRow(row: unknown): ProgrammeItem[] {
  const parsed = ItemRow.parse(row);
  const content = programmeDraft.safeParse(parsed.content);
  return content.success ? [{ id: parsed.id, content: content.data, by: parsed.written_by, createdAt: parsed.created_at }] : [];
}

async function keepIn(tx: Queryable, ask: Parameters<ProgrammeStore['keep']>[0]): Promise<ProgrammeKept> {
  await lockPerson(tx, ask.personId);
  const json = JSON.stringify(ask.content);
  const same = await tx.query(
    `UPDATE programmes SET written_by = coalesce(written_by, $3)
      WHERE id = (SELECT id FROM programmes WHERE person_id = $1 AND content = $2::jsonb ORDER BY created_at LIMIT 1) RETURNING ${COLUMNS}`,
    [ask.personId, json, ask.by],
  );
  const [again] = same.rows.flatMap(itemOfRow);
  if (again !== undefined) return { kind: 'again', item: again };
  const counted = await tx.query('SELECT count(*)::int AS count FROM programmes WHERE person_id = $1', [ask.personId]);
  if (CountRow.parse(counted.rows[0]).count >= PROGRAMMES_MAX) return { kind: 'full' };
  const id = randomUUID();
  await tx.query('INSERT INTO programmes (id, person_id, content, written_by, created_at) VALUES ($1, $2, $3::jsonb, $4, $5)', [
    id,
    ask.personId,
    json,
    ask.by,
    ask.at,
  ]);
  return { kind: 'kept', item: { id, content: ask.content, by: ask.by, createdAt: ask.at } };
}

export function createProgrammeStore(db: Db): ProgrammeStore {
  return Object.freeze({
    mine: async (personId: PersonId): Promise<ProgrammeItem[]> => {
      const found = await db.query(`SELECT ${COLUMNS} FROM programmes WHERE person_id = $1 ORDER BY created_at DESC, id`, [personId]);
      return found.rows.flatMap(itemOfRow);
    },
    keep: (ask: Parameters<ProgrammeStore['keep']>[0]) => db.transaction((tx) => keepIn(tx, ask)),
    remove: async (personId: PersonId, id: string): Promise<void> => {
      await db.query('DELETE FROM programmes WHERE id = $1 AND person_id = $2', [id, personId]);
    },
  });
}
