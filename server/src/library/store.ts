// The moves library as this server keeps it (library_moves, library_pictures, library_reads;
// migrations/1797897600000_fourteen-moves-library.sql): what the job writes, and its claim. What the
// routes read is reads.ts. Every row read is checked with zod; every statement is parameterised.
// Nothing here is about a person.
//
// `claim` keeps the job on one server at a time: one statement takes the single row only when no
// claim still holds (`hold_until`) and a round is under way or due, starting a round when none is,
// so two servers at the same instant reach for it and one of them gets nothing. The row is made by
// the first claim, so a database with none (a new one, or a test's after its reset) starts a round.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import type { Db } from '../people/db.js';
import type { ReadLibraryPicture } from './client.js';
import { createLibraryReads, type LibraryReads, type PictureShape } from './reads.js';
import type { LibraryMove } from './read.js';

export type LibraryClaim = Readonly<{ now: Date; holdUntil: Date; roundDueBefore: Date }>;
/** A page to read: from `offset`, in the round that began at `roundStartedAt`. */
export type Claimed = Readonly<{ offset: number; roundStartedAt: Date }>;

export interface LibraryStore extends LibraryReads {
  /** The page to read now, claimed; null when a claim holds or no round is under way or due. */
  claim(ask: LibraryClaim): Promise<Claimed | null>;
  /** Keeps the moves read, in place of what was kept for them. */
  keep(moves: readonly LibraryMove[], at: Date): Promise<void>;
  /** The next page is read from `offset`, by the next run. */
  advance(offset: number, now: Date): Promise<void>;
  /** The round is done: the moves it did not read, and the pictures no move uses, are deleted. */
  finish(roundStartedAt: Date, now: Date): Promise<void>;
  /** No server reads a page until then. */
  hold(until: Date): Promise<void>;
  /** Keeps a picture read from the copy, by wger's uuid for it; one kept already stays as it is. */
  keepPicture(picture: string, read: ReadLibraryPicture, at: Date): Promise<PictureShape>;
}

const ClaimRow = z.object({ next_offset: z.number().int().min(0), round_started_at: z.date() });
const ShapeRow = z.object({ id: z.string(), width: z.number().int(), height: z.number().int() });

async function claim(db: Db, { now, holdUntil, roundDueBefore }: LibraryClaim): Promise<Claimed | null> {
  const result = await db.query(
    `INSERT INTO library_reads AS r (one, next_offset, round_started_at, hold_until) VALUES (true, 0, $1, $2)
     ON CONFLICT (one) DO UPDATE SET
       next_offset = COALESCE(r.next_offset, 0),
       round_started_at = CASE WHEN r.next_offset IS NULL THEN $1 ELSE r.round_started_at END,
       hold_until = $2
      WHERE r.hold_until <= $1 AND (r.next_offset IS NOT NULL OR r.round_started_at <= $3)
     RETURNING next_offset, round_started_at`,
    [now, holdUntil, roundDueBefore],
  );
  const [row] = result.rows;
  if (row === undefined) return null;
  const read = ClaimRow.parse(row);
  return { offset: read.next_offset, roundStartedAt: read.round_started_at };
}

async function keepOne(db: Db, move: LibraryMove, at: Date): Promise<void> {
  const { picture } = move;
  await db.query(
    `INSERT INTO library_moves (wger_exercise, name, name_key, muscles, also, kit, words_author, words_licence, steps,
                                picture, picture_address, picture_author, picture_licence, source, read_at)
     VALUES ($1, $2, $3, $4::text[], $5::text[], $6::text[], $7, $8, $9::jsonb, $10, $11, $12, $13, $14, $15)
     ON CONFLICT (wger_exercise) DO UPDATE SET
       name = EXCLUDED.name, name_key = EXCLUDED.name_key, muscles = EXCLUDED.muscles, also = EXCLUDED.also, kit = EXCLUDED.kit,
       words_author = EXCLUDED.words_author, words_licence = EXCLUDED.words_licence, steps = EXCLUDED.steps,
       picture = EXCLUDED.picture, picture_address = EXCLUDED.picture_address, picture_author = EXCLUDED.picture_author,
       picture_licence = EXCLUDED.picture_licence, source = EXCLUDED.source, read_at = EXCLUDED.read_at`,
    [
      move.id, move.name, move.key, [...move.muscles], [...move.also], [...move.kit], move.words.author, move.words.licence,
      move.steps === null ? null : JSON.stringify(move.steps),
      picture?.uuid ?? null, picture?.address ?? null, picture?.author ?? null, picture?.licence ?? null,
      move.source, at,
    ],
  );
}

async function finish(db: Db, roundStartedAt: Date, now: Date): Promise<void> {
  await db.query('DELETE FROM library_moves WHERE read_at < $1', [roundStartedAt]);
  await db.query('DELETE FROM library_pictures p WHERE NOT EXISTS (SELECT 1 FROM library_moves m WHERE m.picture = p.picture)');
  await db.query('UPDATE library_reads SET next_offset = NULL, hold_until = $1', [now]);
}

async function keepPicture(db: Db, picture: string, read: ReadLibraryPicture, at: Date): Promise<PictureShape> {
  const result = await db.query(
    `INSERT INTO library_pictures AS was (id, picture, bytes, media_type, width, height, fetched_at) VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (picture) DO UPDATE SET fetched_at = was.fetched_at
     RETURNING id, width, height`,
    [randomUUID(), picture, read.bytes, read.type, read.width, read.height, at],
  );
  return ShapeRow.parse(result.rows[0]);
}

export function createLibraryStore(db: Db): LibraryStore {
  return Object.freeze({
    ...createLibraryReads(db),
    claim: (ask: LibraryClaim) => claim(db, ask),
    keep: async (moves: readonly LibraryMove[], at: Date) => {
      for (const move of moves) await keepOne(db, move, at);
    },
    advance: async (offset: number, now: Date) => {
      await db.query('UPDATE library_reads SET next_offset = $1, hold_until = $2', [offset, now]);
    },
    finish: (roundStartedAt: Date, now: Date) => finish(db, roundStartedAt, now),
    hold: async (until: Date) => {
      await db.query('UPDATE library_reads SET hold_until = $1', [until]);
    },
    keepPicture: (picture: string, read: ReadLibraryPicture, at: Date) => keepPicture(db, picture, read, at),
  });
}
