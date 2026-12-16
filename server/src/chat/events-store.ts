// The timeline's event lines (chat_events), written by the server and read by the timeline and the
// words a coach is given in the group. Every row read is checked with zod; every statement is
// parameterised.
//
// seq orders the lines for a poll: a line that changes (a check-in replaced) or is taken back takes a
// new seq, so a poll after it sees it again, or sees it gone. A line taken back is kept as removed.
//
// Every read goes through `eventLinesOf`. What one reader may see of them (a check-in of a member
// who does not share check-ins, a blocked person's lines) is decided per reader by chat/visible.ts;
// what Automatos may be given, by chat/audience.ts.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { lockCurrent } from '../groups/current-member.js';
import type { Db, Queryable } from '../people/db.js';
import { eventDataOf, type CheckInData, type CrownData, type EventData, type RoundUpData, type SeasonData } from './event-data.js';

export type EventLine = Readonly<{
  id: string;
  seq: number;
  groupId: string;
  memberId: string | null;
  createdAt: Date;
  removed: boolean;
}> &
  EventData;

/** Which lines a read takes: the newest, the ones before a line, or every one after a seq. */
export type LinesAsk =
  | Readonly<{ kind: 'newest'; limit: number }>
  | Readonly<{ kind: 'before'; createdAt: Date; id: string; limit: number }>
  | Readonly<{ kind: 'after'; seq: number; limit: number }>
  | Readonly<{ kind: 'week'; type: 'crown' | 'round_up'; weekMonday: string; limit: number }>;

/** A member's pint line is written at most once in this long. */
export const PINT_LINE_QUIET_MS = 30 * 60_000;

export interface EventStore {
  /** The group's lines a read asks for, newest first (oldest first for `after`, removed ones too). */
  eventLinesOf(groupId: string, ask: LinesAsk): Promise<EventLine[]>;
  /** One of the group's lines that has not been taken back, by its id; null when there is none. */
  lineById(groupId: string, id: string): Promise<EventLine | null>;
  /** The highest seq the group's lines have, or 0. */
  lastSeqOf(groupId: string): Promise<number>;
  /** Writes or changes a member's check-in line for a day: its id, or null when it was unchanged. */
  checkInLine(groupId: string, memberId: string, day: string, data: CheckInData, at: Date): Promise<string | null>;
  /** Takes a member's check-in line for a day back. */
  removeCheckInLine(memberId: string, day: string, at: Date): Promise<void>;
  /** A pint line, unless the member had one in the last 30 minutes: its id, or null when not written. */
  pintLine(groupId: string, memberId: string, at: Date): Promise<string | null>;
  /** A week's crown line, once: whether this call wrote it. */
  crownLine(groupId: string, weekMonday: string, data: CrownData, at: Date): Promise<boolean>;
  /** A week's round-up line, once: whether this call wrote it (the round-up's claim). */
  roundUpLine(groupId: string, weekMonday: string, data: RoundUpData, at: Date): Promise<boolean>;
  /** A season's line, once, keyed by its first day: whether this call wrote it. */
  seasonLine(groupId: string, data: SeasonData, at: Date): Promise<boolean>;
}

const SEQ = z
  .string()
  .regex(/^\d{1,15}$/)
  .transform(Number);

const LineRow = z.object({
  id: z.string(),
  seq: SEQ,
  group_id: z.string(),
  member_id: z.string().nullable(),
  type: z.string(),
  data: z.unknown(),
  created_at: z.date(),
  removed_at: z.date().nullable(),
});

export const COLUMNS = 'id, seq::text AS seq, group_id, member_id, type, data, created_at, removed_at';
export const NEXT_SEQ = "nextval(pg_get_serial_sequence('chat_events', 'seq'))";

/**
 * Every write of a group's lines first takes this lock, held to the end of its transaction, so a
 * group's seqs are taken and committed one writer at a time: once a seq is seen, every lower seq of
 * the group is already committed, and a poll that has read up to it misses none.
 */
const LOCK_LINES = "SELECT pg_advisory_xact_lock(hashtextextended('fourteen.chat_events:' || $1::text, 0))";

export async function lockLines(q: Queryable, groupId: string): Promise<void> {
  await q.query(LOCK_LINES, [groupId]);
}

/** A row of chat_events as a line, or null when it holds something this server cannot read. */
export function lineOf(row: unknown): EventLine | null {
  const parsed = LineRow.parse(row);
  const typed = eventDataOf(parsed.type, parsed.data);
  if (typed === null) return null;
  return {
    id: parsed.id,
    seq: parsed.seq,
    groupId: parsed.group_id,
    memberId: parsed.member_id,
    createdAt: parsed.created_at,
    removed: parsed.removed_at !== null,
    ...typed,
  };
}

function queryOf(ask: LinesAsk): Readonly<{ where: string; order: string; params: readonly unknown[] }> {
  switch (ask.kind) {
    case 'newest':
      return { where: 'removed_at IS NULL', order: 'created_at DESC, id DESC', params: [] };
    case 'before':
      return {
        where: 'removed_at IS NULL AND (created_at, id) < ($3::timestamptz, $4::uuid)',
        order: 'created_at DESC, id DESC',
        params: [ask.createdAt, ask.id],
      };
    case 'after':
      return { where: 'seq > $3', order: 'seq ASC', params: [ask.seq] };
    case 'week':
      return { where: 'type = $3 AND week_monday = $4::date', order: 'seq ASC', params: [ask.type, ask.weekMonday] };
  }
}

async function eventLinesOf(db: Db, groupId: string, ask: LinesAsk): Promise<EventLine[]> {
  const query = queryOf(ask);
  const result = await db.query(
    `SELECT ${COLUMNS} FROM chat_events WHERE group_id = $1 AND ${query.where} ORDER BY ${query.order} LIMIT $2`,
    [groupId, ask.limit, ...query.params],
  );
  return result.rows.flatMap((row) => {
    const line = lineOf(row);
    return line === null ? [] : [line];
  });
}

/** Inside a join's transaction: the new member's joined line. */
export async function joinedLine(q: Queryable, groupId: string, memberId: string, at: Date): Promise<void> {
  await lockLines(q, groupId);
  await q.query(
    `INSERT INTO chat_events (id, group_id, member_id, type, data, created_at) VALUES ($1, $2, $3, 'joined', '{}', $4)`,
    [randomUUID(), groupId, memberId, at],
  );
}

const IdRow = z.object({ id: z.string() });

/**
 * Inside a transaction that holds the group's lines and the member's row (in that order): the
 * member's check-in line for the day, written or put back; null when it was already as it is.
 */
export async function checkInLineIn(
  tx: Queryable,
  groupId: string,
  memberId: string,
  day: string,
  data: CheckInData,
  at: Date,
): Promise<string | null> {
  const written = await tx.query(
    `INSERT INTO chat_events AS e (id, group_id, member_id, type, day, data, created_at)
     VALUES ($1, $2, $3, 'check_in', $4, $5, $6)
     ON CONFLICT (member_id, day) WHERE type = 'check_in' DO UPDATE
        SET data = EXCLUDED.data, seq = ${NEXT_SEQ}, removed_at = NULL,
            created_at = CASE WHEN e.removed_at IS NULL THEN e.created_at ELSE EXCLUDED.created_at END
      WHERE e.data IS DISTINCT FROM EXCLUDED.data OR e.removed_at IS NOT NULL
     RETURNING e.id`,
    [randomUUID(), groupId, memberId, day, JSON.stringify(data), at],
  );
  return written.rows[0] === undefined ? null : IdRow.parse(written.rows[0]).id;
}

async function checkInLine(db: Db, groupId: string, memberId: string, day: string, data: CheckInData, at: Date): Promise<string | null> {
  return db.transaction(async (tx) => {
    await lockLines(tx, groupId);
    await lockCurrent(tx, memberId);
    return checkInLineIn(tx, groupId, memberId, day, data, at);
  });
}

/** Inside a transaction that holds the group's lines: the member's check-in line for the day taken back, with its cheers. */
export async function removeCheckInLineIn(tx: Queryable, memberId: string, day: string, at: Date): Promise<void> {
  const taken = await tx.query(
    `UPDATE chat_events SET removed_at = $3, seq = ${NEXT_SEQ}
      WHERE member_id = $1 AND day = $2 AND type = 'check_in' AND removed_at IS NULL RETURNING id`,
    [memberId, day, at],
  );
  // A line taken back takes its cheers with it (cheers/store.ts).
  const ids = taken.rows.map((row) => IdRow.parse(row).id);
  if (ids.length > 0) await tx.query('DELETE FROM cheers WHERE event_id = ANY($1::uuid[])', [ids]);
}

async function removeCheckInLine(db: Db, memberId: string, day: string, at: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const group = await tx.query('SELECT group_id::text AS group_id FROM members WHERE id = $1', [memberId]);
    const groupId = z.object({ group_id: z.string() }).safeParse(group.rows[0]);
    if (!groupId.success) return;
    await lockLines(tx, groupId.data.group_id);
    await removeCheckInLineIn(tx, memberId, day, at);
  });
}

async function pintLine(db: Db, groupId: string, memberId: string, at: Date): Promise<string | null> {
  return db.transaction(async (tx) => {
    // The group's lines first, then the member: the order leaving takes them (groups/current-member.ts).
    await lockLines(tx, groupId);
    await lockCurrent(tx, memberId);
    const written = await tx.query(
      `INSERT INTO chat_events (id, group_id, member_id, type, data, created_at)
       SELECT $1, $2, $3, 'pint', '{}', $4
        WHERE NOT EXISTS (SELECT 1 FROM chat_events
                           WHERE member_id = $3 AND type = 'pint' AND created_at > $5)
       RETURNING id`,
      [randomUUID(), groupId, memberId, at, new Date(at.getTime() - PINT_LINE_QUIET_MS)],
    );
    return written.rows[0] === undefined ? null : IdRow.parse(written.rows[0]).id;
  });
}

async function weekLine(db: Db, type: 'crown' | 'round_up', groupId: string, weekMonday: string, data: unknown, at: Date): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockLines(tx, groupId);
    const written = await tx.query(
      `INSERT INTO chat_events (id, group_id, type, week_monday, data, created_at) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (group_id, type, week_monday) WHERE type IN ('crown', 'round_up') DO NOTHING
       RETURNING id`,
      [randomUUID(), groupId, type, weekMonday, JSON.stringify(data), at],
    );
    return written.rows.length > 0;
  });
}

async function seasonLine(db: Db, groupId: string, data: SeasonData, at: Date): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockLines(tx, groupId);
    const written = await tx.query(
      `INSERT INTO chat_events (id, group_id, type, day, data, created_at) VALUES ($1, $2, 'season', $3, $4, $5)
       ON CONFLICT (group_id, day) WHERE type = 'season' DO NOTHING
       RETURNING id`,
      [randomUUID(), groupId, data.startsOn, JSON.stringify(data), at],
    );
    return written.rows.length > 0;
  });
}

export function createEventStore(db: Db): EventStore {
  return Object.freeze({
    eventLinesOf: (groupId: string, ask: LinesAsk) => eventLinesOf(db, groupId, ask),
    lineById: async (groupId: string, id: string): Promise<EventLine | null> => {
      const result = await db.query(`SELECT ${COLUMNS} FROM chat_events WHERE group_id = $1 AND id = $2 AND removed_at IS NULL`, [
        groupId,
        id,
      ]);
      return result.rows[0] === undefined ? null : lineOf(result.rows[0]);
    },
    lastSeqOf: async (groupId: string): Promise<number> => {
      const result = await db.query('SELECT coalesce(max(seq), 0)::text AS seq FROM chat_events WHERE group_id = $1', [groupId]);
      return z.object({ seq: SEQ }).parse(result.rows[0]).seq;
    },
    checkInLine: (groupId: string, memberId: string, day: string, data: CheckInData, at: Date) =>
      checkInLine(db, groupId, memberId, day, data, at),
    removeCheckInLine: (memberId: string, day: string, at: Date) => removeCheckInLine(db, memberId, day, at),
    pintLine: (groupId: string, memberId: string, at: Date) => pintLine(db, groupId, memberId, at),
    crownLine: (groupId: string, weekMonday: string, data: CrownData, at: Date) =>
      weekLine(db, 'crown', groupId, weekMonday, data, at),
    roundUpLine: (groupId: string, weekMonday: string, data: RoundUpData, at: Date) =>
      weekLine(db, 'round_up', groupId, weekMonday, data, at),
    seasonLine: (groupId: string, data: SeasonData, at: Date) => seasonLine(db, groupId, data, at),
  });
}
