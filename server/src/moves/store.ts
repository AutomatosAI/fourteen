// The kept copy of wger's pictures and steps (move_pictures, move_steps, move_fetches;
// migrations/1797724800005_fourteen-moves.sql), by wger's exercise id. Every row read is checked with
// zod; every statement is parameterised. Nothing here is about a person.
//
// `claim` is what keeps the job on one server at a time: it takes the one exercise that has waited
// longest (never asked for first), only when no claim still holds (`hold_until`), so two servers at
// the same instant reach for the same row and one of them gets nothing.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import type { Db } from '../people/db.js';
import type { PictureType } from './picture.js';
import type { Credited, FetchedPicture, FetchedSteps } from './wger.js';

export type KeptPicture = Credited & Readonly<{ id: string; width: number; height: number; source: string }>;
export type KeptSteps = Credited & Readonly<{ steps: readonly string[]; source: string }>;
export type KeptMove = Readonly<{ picture: KeptPicture | null; steps: KeptSteps | null }>;
export type PictureBytes = Readonly<{ type: PictureType; bytes: Buffer }>;

export type Claim = Readonly<{ exercises: readonly number[]; now: Date; askedBefore: Date; holdUntil: Date }>;
/** What came of a fetch: null takes the copy away (wger has none Fourteen may use now). */
export type Kept<T> = Readonly<{ exercise: number; source: string; at: Date; what: T | null }>;

export interface MoveStore {
  /** What is kept for each exercise; one with nothing kept is left out. */
  kept(exercises: readonly number[]): Promise<ReadonlyMap<number, KeptMove>>;
  pictureBytes(id: string): Promise<PictureBytes | null>;
  /** The next exercise to ask wger for, marked as asked for; null when none is due or a claim holds. */
  claim(ask: Claim): Promise<number | null>;
  /** No server asks wger for anything until then. */
  holdUntil(exercise: number, until: Date): Promise<void>;
  keepPicture(kept: Kept<FetchedPicture>): Promise<void>;
  keepSteps(kept: Kept<FetchedSteps>): Promise<void>;
  /** Deletes the copies of exercises the list no longer names. */
  prune(exercises: readonly number[]): Promise<void>;
}

const Bytes = z
  .instanceof(Uint8Array)
  .transform((bytes) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
const PictureRow = z.object({
  wger_exercise: z.number().int(),
  id: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  author: z.string().min(1),
  licence: z.string().min(1),
  source: z.string(),
});
const StepsRow = z.object({
  wger_exercise: z.number().int(),
  steps: z.array(z.string()).min(1),
  author: z.string().min(1),
  licence: z.string().min(1),
  source: z.string(),
});
const BytesRow = z.object({ media_type: z.enum(['image/jpeg', 'image/png']), bytes: Bytes });
const ClaimRow = z.object({ wger_exercise: z.number().int() });

async function kept(db: Db, exercises: readonly number[]): Promise<ReadonlyMap<number, KeptMove>> {
  if (exercises.length === 0) return new Map();
  const ids = [[...exercises]];
  const pictures = await db.query(
    'SELECT wger_exercise, id, width, height, author, licence, source FROM move_pictures WHERE wger_exercise = ANY($1::int[])',
    ids,
  );
  const steps = await db.query('SELECT wger_exercise, steps, author, licence, source FROM move_steps WHERE wger_exercise = ANY($1::int[])', ids);
  const pictureOf = new Map(pictures.rows.map((row) => PictureRow.parse(row)).map(({ wger_exercise, ...one }) => [wger_exercise, one]));
  const stepsOf = new Map(steps.rows.map((row) => StepsRow.parse(row)).map(({ wger_exercise, ...one }) => [wger_exercise, one]));
  const found = exercises.filter((id) => pictureOf.has(id) || stepsOf.has(id));
  return new Map(found.map((id) => [id, { picture: pictureOf.get(id) ?? null, steps: stepsOf.get(id) ?? null }]));
}

/** The checked list's picture by its id, or else the moves library's (library/store.ts). */
async function pictureBytes(db: Db, id: string): Promise<PictureBytes | null> {
  const result = await db.query(
    `SELECT media_type, bytes FROM move_pictures WHERE id = $1
     UNION ALL SELECT media_type, bytes FROM library_pictures WHERE id = $1 LIMIT 1`,
    [id],
  );
  const [row] = result.rows;
  if (row === undefined) return null;
  const { media_type: type, bytes } = BytesRow.parse(row);
  return { type, bytes };
}

async function claim(db: Db, { exercises, now, askedBefore, holdUntil }: Claim): Promise<number | null> {
  const result = await db.query(
    `INSERT INTO move_fetches AS f (wger_exercise, tried_at, hold_until)
     SELECT listed.id, $2, $4
       FROM unnest($1::int[]) WITH ORDINALITY AS listed (id, place)
       LEFT JOIN move_fetches was ON was.wger_exercise = listed.id
      WHERE (was.tried_at IS NULL OR was.tried_at <= $3)
        AND NOT EXISTS (SELECT 1 FROM move_fetches holding WHERE holding.hold_until > $2)
      ORDER BY was.tried_at NULLS FIRST, listed.place
      LIMIT 1
     ON CONFLICT (wger_exercise) DO UPDATE SET tried_at = EXCLUDED.tried_at, hold_until = EXCLUDED.hold_until
      WHERE f.tried_at <= $3 AND f.hold_until <= $2
     RETURNING wger_exercise`,
    [[...exercises], now, askedBefore, holdUntil],
  );
  const [row] = result.rows;
  return row === undefined ? null : ClaimRow.parse(row).wger_exercise;
}

/** The picture in place of the one kept; the same bytes keep their id, other bytes get a new one. */
async function keepPicture(db: Db, { exercise, source, at, what }: Kept<FetchedPicture>): Promise<void> {
  if (what === null) {
    await db.query('DELETE FROM move_pictures WHERE wger_exercise = $1', [exercise]);
    return;
  }
  await db.query(
    `INSERT INTO move_pictures AS was (id, wger_exercise, bytes, media_type, width, height, author, licence, source, fetched_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (wger_exercise) DO UPDATE SET
       id = CASE WHEN was.bytes = EXCLUDED.bytes THEN was.id ELSE EXCLUDED.id END,
       bytes = EXCLUDED.bytes, media_type = EXCLUDED.media_type, width = EXCLUDED.width, height = EXCLUDED.height,
       author = EXCLUDED.author, licence = EXCLUDED.licence, source = EXCLUDED.source, fetched_at = EXCLUDED.fetched_at`,
    [randomUUID(), exercise, what.bytes, what.type, what.width, what.height, what.author, what.licence, source, at],
  );
}

async function keepSteps(db: Db, { exercise, source, at, what }: Kept<FetchedSteps>): Promise<void> {
  if (what === null) {
    await db.query('DELETE FROM move_steps WHERE wger_exercise = $1', [exercise]);
    return;
  }
  await db.query(
    `INSERT INTO move_steps (wger_exercise, steps, author, licence, source, fetched_at) VALUES ($1, $2::jsonb, $3, $4, $5, $6)
     ON CONFLICT (wger_exercise) DO UPDATE SET steps = EXCLUDED.steps, author = EXCLUDED.author, licence = EXCLUDED.licence,
       source = EXCLUDED.source, fetched_at = EXCLUDED.fetched_at`,
    [exercise, JSON.stringify(what.steps), what.author, what.licence, source, at],
  );
}

export function createMoveStore(db: Db): MoveStore {
  return Object.freeze({
    kept: (exercises: readonly number[]) => kept(db, exercises),
    pictureBytes: (id: string) => pictureBytes(db, id),
    claim: (ask: Claim) => claim(db, ask),
    holdUntil: async (exercise: number, until: Date) => {
      await db.query('UPDATE move_fetches SET hold_until = $2 WHERE wger_exercise = $1', [exercise, until]);
    },
    keepPicture: (one: Kept<FetchedPicture>) => keepPicture(db, one),
    keepSteps: (one: Kept<FetchedSteps>) => keepSteps(db, one),
    prune: async (exercises: readonly number[]) => {
      for (const table of ['move_pictures', 'move_steps', 'move_fetches'] as const) {
        await db.query(`DELETE FROM ${table} WHERE wger_exercise <> ALL($1::int[])`, [[...exercises]]);
      }
    },
  });
}
