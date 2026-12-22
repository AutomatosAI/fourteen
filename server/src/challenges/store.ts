// The week's challenge in the database (migrations/1797292800002_fourteen-challenges.sql): one row a
// group a week, keyed by the week's first day in its season (in `week_monday`, as the season's crown
// and round-up are), and its lines. Every row read is checked with zod; every statement is
// parameterised.
//
// Setting a week's challenge is one transaction under the group's lines lock: the row (the claim:
// ON CONFLICT DO NOTHING, so two servers set it once) and its `challenge_set` line. A swap changes
// the row once a week and the line in place (a new seq, so a poll sees it again). The
// `challenge_done` lines are put right from who has done it now (challenges/score.ts): a line for
// each member who has, taken back (removed, its cheers with it) for one who no longer has, and only
// for a current member, read under the same lock leaving takes first, so a member who has left
// never gets one back. A line for one who has done it only by what was read from Health Connect is
// marked, so no coach is given it (chat/audience.ts); a mark that changes on its own is put right
// quietly (no new seq), since no app reads it.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { lockLines, NEXT_SEQ } from '../chat/events-store.js';
import type { Db, Queryable } from '../people/db.js';
import { CHALLENGE_KINDS, type ChallengeKind } from './kinds.js';

export type Challenge = Readonly<{ weekStartsOn: string; kind: ChallengeKind; swapped: boolean }>;

/** Who has done a week's challenge, as its lines should say. */
export type DoneLines = Readonly<{ members: readonly string[]; group: boolean }>;
/** The same, with who has done it without what was read from Health Connect; all of them when not given. */
export type Done = DoneLines & Readonly<{ forCoach?: DoneLines }>;

export interface ChallengeStore {
  challengeOn(groupId: string, weekStartsOn: string): Promise<Challenge | null>;
  challengesIn(groupId: string, firstDays: readonly string[]): Promise<Challenge[]>;
  /** Sets the week's challenge and writes its line: the line's id, or null when it was already set. */
  set(groupId: string, weekStartsOn: string, kind: ChallengeKind, at: Date): Promise<string | null>;
  /** Swaps the week's challenge from `from` to `to`, once a week: whether this call did. */
  swap(groupId: string, weekStartsOn: string, from: ChallengeKind, to: ChallengeKind): Promise<boolean>;
  /** Puts the week's `challenge_done` lines right. */
  syncDone(groupId: string, weekStartsOn: string, kind: ChallengeKind, done: Done, at: Date): Promise<void>;
}

const ChallengeRow = z.object({ week_monday: z.string(), kind: z.enum(CHALLENGE_KINDS), swapped: z.boolean() });
const DoneRow = z.object({ id: z.string(), member_id: z.string().nullable(), removed: z.boolean(), kind: z.string().nullable(), marked: z.boolean() });
const IdRow = z.object({ id: z.string() });

const challengeOf = (row: unknown): Challenge => {
  const parsed = ChallengeRow.parse(row);
  return { weekStartsOn: parsed.week_monday, kind: parsed.kind, swapped: parsed.swapped };
};

async function set(db: Db, groupId: string, weekStartsOn: string, kind: ChallengeKind, at: Date): Promise<string | null> {
  return db.transaction(async (tx) => {
    await lockLines(tx, groupId);
    const claimed = await tx.query(
      `INSERT INTO challenges (group_id, week_monday, kind, set_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (group_id, week_monday) DO NOTHING RETURNING group_id`,
      [groupId, weekStartsOn, kind, at],
    );
    if (claimed.rows.length === 0) return null;
    const line = await tx.query(
      `INSERT INTO chat_events (id, group_id, type, week_monday, data, created_at)
       VALUES ($1, $2, 'challenge_set', $3, $4, $5) RETURNING id`,
      [randomUUID(), groupId, weekStartsOn, JSON.stringify({ kind }), at],
    );
    return IdRow.parse(line.rows[0]).id;
  });
}

async function swap(db: Db, groupId: string, weekStartsOn: string, from: ChallengeKind, to: ChallengeKind): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockLines(tx, groupId);
    const swapped = await tx.query(
      `UPDATE challenges SET kind = $4, swapped = true
        WHERE group_id = $1 AND week_monday = $2 AND kind = $3 AND NOT swapped RETURNING group_id`,
      [groupId, weekStartsOn, from, to],
    );
    if (swapped.rows.length === 0) return false;
    await tx.query(
      `UPDATE chat_events SET data = $3, seq = ${NEXT_SEQ}
        WHERE group_id = $1 AND week_monday = $2 AND type = 'challenge_set'`,
      [groupId, weekStartsOn, JSON.stringify({ kind: to })],
    );
    return true;
  });
}

async function doneLinesOf(tx: Queryable, groupId: string, weekStartsOn: string): Promise<z.infer<typeof DoneRow>[]> {
  const found = await tx.query(
    `SELECT id, member_id, (removed_at IS NOT NULL) AS removed, data ->> 'kind' AS kind, data ? 'healthConnect' AS marked FROM chat_events
      WHERE group_id = $1 AND week_monday = $2 AND type = 'challenge_done'`,
    [groupId, weekStartsOn],
  );
  return found.rows.map((row) => DoneRow.parse(row));
}

async function takeBack(tx: Queryable, lineId: string, at: Date): Promise<void> {
  await tx.query(`UPDATE chat_events SET removed_at = $2, seq = ${NEXT_SEQ} WHERE id = $1`, [lineId, at]);
  await tx.query('DELETE FROM cheers WHERE event_id = $1', [lineId]);
}

type LineAsk = Readonly<{ groupId: string; weekStartsOn: string; memberId: string | null; data: string; at: Date }>;

/** Writes the line, or brings it back with the kind of now; a member's only while they are current. */
async function putLine(tx: Queryable, ask: LineAsk, held: z.infer<typeof DoneRow> | undefined): Promise<void> {
  if (held === undefined) {
    await tx.query(
      `INSERT INTO chat_events (id, group_id, member_id, type, week_monday, data, created_at)
       SELECT $1, $2, $3::uuid, 'challenge_done', $4, $5, $6
        WHERE $3::uuid IS NULL OR EXISTS (SELECT 1 FROM members WHERE id = $3::uuid AND left_at IS NULL)`,
      [randomUUID(), ask.groupId, ask.memberId, ask.weekStartsOn, ask.data, ask.at],
    );
    return;
  }
  await tx.query(
    `UPDATE chat_events SET removed_at = NULL, data = $2, seq = ${NEXT_SEQ}, created_at = $3
      WHERE id = $1
        AND (member_id IS NULL OR EXISTS (SELECT 1 FROM members m WHERE m.id = chat_events.member_id AND m.left_at IS NULL))`,
    [held.id, ask.data, ask.at],
  );
}

type DoneLine = z.infer<typeof DoneRow>;
type Put = Readonly<{ memberId: string | null; line: DoneLine | undefined; marked: boolean }>;
/** `marks`: the lines right but for their mark. */
type Changes = Readonly<{ puts: readonly Put[]; takes: readonly DoneLine[]; marks: readonly Put[] }>;

const lineData = (kind: ChallengeKind, marked: boolean): string => JSON.stringify({ kind, ...(marked ? { healthConnect: true } : {}) });

/** What must change for the lines held to say who has done it now: nothing, mostly. */
function changesOf(held: readonly DoneLine[], kind: ChallengeKind, done: Done): Changes {
  const wanted: readonly (string | null)[] = [...done.members, ...(done.group ? [null] : [])];
  const forCoach = done.forCoach ?? done;
  const isMarked = (memberId: string | null): boolean => (memberId === null ? !forCoach.group : !forCoach.members.includes(memberId));
  const every = wanted.map((memberId): Put => ({ memberId, line: held.find((one) => one.member_id === memberId), marked: isMarked(memberId) }));
  const isRight = ({ line }: Put): boolean => line !== undefined && !line.removed && line.kind === kind;
  return {
    puts: every.filter((put) => !isRight(put)),
    takes: held.filter((one) => !one.removed && !wanted.includes(one.member_id)),
    marks: every.filter((put) => isRight(put) && put.line?.marked !== put.marked),
  };
}

const isNone = ({ puts, takes, marks }: Changes): boolean => puts.length + takes.length + marks.length === 0;

/** Puts the week's lines right. The minute's job calls this for every group with a challenge, so
 * the lines are first compared with a plain read, and a transaction (with the group's lines lock) is
 * opened only when one must change; inside it they are read and compared again. */
async function syncDone(db: Db, groupId: string, weekStartsOn: string, kind: ChallengeKind, done: Done, at: Date): Promise<void> {
  if (isNone(changesOf(await doneLinesOf(db, groupId, weekStartsOn), kind, done))) return;
  await db.transaction(async (tx) => {
    await lockLines(tx, groupId);
    const changes = changesOf(await doneLinesOf(tx, groupId, weekStartsOn), kind, done);
    for (const { memberId, line, marked } of changes.puts) {
      await putLine(tx, { groupId, weekStartsOn, memberId, data: lineData(kind, marked), at }, line);
    }
    for (const { line, marked } of changes.marks) {
      await tx.query('UPDATE chat_events SET data = $2 WHERE id = $1', [line?.id, lineData(kind, marked)]);
    }
    for (const line of changes.takes) await takeBack(tx, line.id, at);
  });
}

export function createChallengeStore(db: Db): ChallengeStore {
  const COLUMNS = 'week_monday::text AS week_monday, kind, swapped';
  return Object.freeze({
    challengeOn: async (groupId: string, weekStartsOn: string): Promise<Challenge | null> => {
      const result = await db.query(`SELECT ${COLUMNS} FROM challenges WHERE group_id = $1 AND week_monday = $2`, [groupId, weekStartsOn]);
      return result.rows[0] === undefined ? null : challengeOf(result.rows[0]);
    },
    challengesIn: async (groupId: string, firstDays: readonly string[]): Promise<Challenge[]> => {
      if (firstDays.length === 0) return [];
      const result = await db.query(
        `SELECT ${COLUMNS} FROM challenges WHERE group_id = $1 AND week_monday = ANY($2::date[]) ORDER BY week_monday`,
        [groupId, [...firstDays]],
      );
      return result.rows.map(challengeOf);
    },
    set: (groupId: string, weekStartsOn: string, kind: ChallengeKind, at: Date) => set(db, groupId, weekStartsOn, kind, at),
    swap: (groupId: string, weekStartsOn: string, from: ChallengeKind, to: ChallengeKind) => swap(db, groupId, weekStartsOn, from, to),
    syncDone: (groupId: string, weekStartsOn: string, kind: ChallengeKind, done: Done, at: Date) =>
      syncDone(db, groupId, weekStartsOn, kind, done, at),
  });
}
