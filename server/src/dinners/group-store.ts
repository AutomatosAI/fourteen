// A group's dinners for a week and their one list (migrations/1798156800001_fourteen-group-dinners.sql;
// docs/api.md, "A group's dinners"). Every row read is checked with zod; every statement is
// parameterised.
//
// Every write is one transaction that holds, in the order leaving takes them (groups/leaving.ts,
// groups/current-member.ts), the group's lines and the member's row, so two writes of a group happen
// one after the other: two shares at once make one, the 41st added thing is refused, and a leave never
// leaves a row behind. Every change is told on the chat's channel in that transaction.
//
// Who may do what is decided here, under those locks: `apart` (the memberIds in a block with the
// caller, either way) makes a week shared by one of them read as not there, `role` is read with the
// member's row. The one write outside it is the share that finds dinners there, which a block does
// not hide (already_shared, not_yours).

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { lockLines, NEXT_SEQ } from '../chat/events-store.js';
import { MembershipEnded } from '../groups/current-member.js';
import type { Db, Queryable } from '../people/db.js';
import { addDays, localDateOf } from '../scoring/calendar.js';
import { AISLES, dinnersDraft, type Dinners } from './content.js';
import { ownLinesOf, readsLine, replacementOf, type Apart, type OwnLine } from './group-lines.js';
import { ADDED_MAX, GROUP_DINNERS_KEPT_DAYS, type Added } from './shared-schemas.js';

const DAYS_TO_SUNDAY = 6;

export type SharedLine = Readonly<{
  id: string;
  place: number;
  aisle: (typeof AISLES)[number];
  item: string;
  amount: string | null;
  /** The member who added it; null for one of the dinners' own. */
  addedBy: string | null;
  ticked: boolean;
  tickedBy: string | null;
  tickAt: Date | null;
}>;

export type SharedDinners = Readonly<{
  id: string;
  week: string;
  sharerId: string;
  by: 'chef' | null;
  content: Dinners;
  lines: readonly SharedLine[];
}>;

/** The group, and the caller's membership in it. */
export type Seat = Readonly<{ groupId: string; memberId: string; week: string }>;
export type Reading = Seat & Readonly<{ apart: Apart }>;

export type Sharing = Seat & Readonly<{ content: Dinners; by: 'chef' | null; replace: boolean; at: Date }>;
/** `at` is when the phone made the tick, already no later than the server's clock. */
export type Tick = Reading & Readonly<{ itemId: string; ticked: boolean; at: Date }>;

/** `none`: the group has no dinners for the week. `apart`: the one who shared them and the caller are
 * apart by a block. */
export type Absent = 'none' | 'apart';

export interface GroupDinnerStore {
  read(groupId: string, week: string): Promise<SharedDinners | null>;
  byId(groupId: string, id: string): Promise<SharedDinners | null>;
  share(ask: Sharing): Promise<'shared' | 'already_shared' | 'not_yours'>;
  takeBack(ask: Reading & Readonly<{ at: Date }>): Promise<'done' | 'not_yours' | Absent>;
  add(ask: Reading & Readonly<{ added: Added }>): Promise<Readonly<{ line: SharedLine }> | 'full' | Absent>;
  tick(ask: Tick): Promise<Readonly<{ line: SharedLine }> | 'no_item' | Absent>;
  takeOff(ask: Reading & Readonly<{ itemId: string }>): Promise<'done' | 'not_yours' | Absent>;
  /** Deletes, and takes back the line of, the dinners whose week's Sunday is more than GROUP_DINNERS_KEPT_DAYS before today on the
   * group's clock: how many. */
  deleteOld(now: Date): Promise<number>;
}

const LineRow = z
  .object({
    id: z.string(),
    place: z.number().int(),
    aisle: z.enum(AISLES),
    item: z.string(),
    amount: z.string().nullable(),
    member_id: z.string().nullable(),
    ticked: z.boolean(),
    ticked_by: z.string().nullable(),
    tick_at: z.coerce.date().nullable(),
  })
  .transform(({ member_id, ticked_by, tick_at, ...line }): SharedLine => ({ ...line, addedBy: member_id, tickedBy: ticked_by, tickAt: tick_at }));

const DinnersRow = z.object({
  id: z.string(),
  week: z.string(),
  member_id: z.string(),
  content: z.unknown(),
  written_by: z.enum(['chef']).nullable(),
  lines: z.array(LineRow),
});

const LINE_COLUMNS = 'id, place, aisle, item, amount, member_id, ticked, ticked_by, tick_at';
/** One statement, so the dinners and their list are read as of one moment. */
const SELECT = `SELECT d.id, d.week_monday::text AS week, d.member_id, d.content, d.written_by,
    coalesce((SELECT json_agg(i) FROM (SELECT ${LINE_COLUMNS} FROM group_dinner_items WHERE dinners_id = d.id ORDER BY place) i), '[]') AS lines
  FROM group_dinners d WHERE d.group_id = $1`;

/** Dinners this server cannot read are as none. */
async function dinnersWhere(q: Queryable, clause: string, params: readonly unknown[]): Promise<SharedDinners | null> {
  const found = await q.query(`${SELECT} AND ${clause}`, params);
  if (found.rows[0] === undefined) return null;
  const row = DinnersRow.parse(found.rows[0]);
  const content = dinnersDraft.safeParse(row.content);
  if (!content.success) return null;
  return { id: row.id, week: row.week, sharerId: row.member_id, by: row.written_by, content: content.data, lines: row.lines };
}

/** The dinners' lines, whether or not the content can still be read. */
async function linesOf(tx: Queryable, dinnersId: string): Promise<SharedLine[]> {
  const found = await tx.query(`SELECT ${LINE_COLUMNS} FROM group_dinner_items WHERE dinners_id = $1 ORDER BY place`, [dinnersId]);
  return found.rows.map((row) => LineRow.parse(row));
}

const read = (q: Queryable, groupId: string, week: string) => dinnersWhere(q, 'd.week_monday = $2', [groupId, week]);

const HeadRow = z.object({ id: z.string(), member_id: z.string() });
type Head = z.infer<typeof HeadRow>;

async function headOf(tx: Queryable, seat: Seat): Promise<Head | null> {
  const found = await tx.query('SELECT id, member_id FROM group_dinners WHERE group_id = $1 AND week_monday = $2', [seat.groupId, seat.week]);
  return found.rows[0] === undefined ? null : HeadRow.parse(found.rows[0]);
}

const tell = async (tx: Queryable, groupId: string): Promise<void> => {
  await tx.query('SELECT chat_live_tell($1::uuid)', [groupId]);
};

type Role = 'owner' | 'member';
const RoleRow = z.object({ role: z.enum(['owner', 'member']) });

/** A write of the group by a current member: MembershipEnded when the membership has ended. The group's
 * row is taken first, as the rows written here refer to it and a leave holds it. */
function inSeat<T>(db: Db, seat: Seat, work: (tx: Queryable, role: Role) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query('SELECT 1 FROM groups WHERE id = $1 FOR KEY SHARE', [seat.groupId]);
    await lockLines(tx, seat.groupId);
    const member = await tx.query('SELECT role FROM members WHERE id = $1 AND group_id = $2 AND left_at IS NULL FOR UPDATE', [
      seat.memberId,
      seat.groupId,
    ]);
    if (member.rows[0] === undefined) throw new MembershipEnded();
    return work(tx, RoleRow.parse(member.rows[0]).role);
  });
}

/** The same, on the week's dinners as the caller may have them. */
function onDinners<T>(db: Db, ask: Reading, work: (tx: Queryable, head: Head, role: Role) => Promise<T>): Promise<T | Absent> {
  return inSeat<T | Absent>(db, ask, async (tx, role) => {
    const head = await headOf(tx, ask);
    if (head === null) return 'none';
    return ask.apart.has(head.member_id) ? 'apart' : work(tx, head, role);
  });
}

async function insertLine(tx: Queryable, dinnersId: string, place: number, line: OwnLine, memberId: string | null): Promise<SharedLine> {
  const made = await tx.query(
    `INSERT INTO group_dinner_items (id, dinners_id, place, aisle, item, amount, member_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${LINE_COLUMNS}`,
    [randomUUID(), dinnersId, place, line.aisle, line.item, line.amount, memberId],
  );
  return LineRow.parse(made.rows[0]);
}

/** The week's line in the chat, in the name of whoever shares it now. */
async function writeLine(tx: Queryable, ask: Sharing): Promise<void> {
  await tx.query(
    `INSERT INTO chat_events (id, group_id, member_id, type, week_monday, data, created_at)
     VALUES ($1, $2, $3, 'dinners_shared', $4, $5, $6)
     ON CONFLICT (group_id, week_monday) WHERE type = 'dinners_shared' AND removed_at IS NULL DO NOTHING`,
    [randomUUID(), ask.groupId, ask.memberId, ask.week, JSON.stringify({ week: ask.week }), ask.at],
  );
}

async function takeBackLine(tx: Queryable, { groupId, week }: Pick<Seat, 'groupId' | 'week'>, at: Date): Promise<void> {
  await tx.query(
    `UPDATE chat_events SET removed_at = $3, seq = ${NEXT_SEQ}
      WHERE group_id = $1 AND week_monday = $2 AND type = 'dinners_shared' AND removed_at IS NULL`,
    [groupId, week, at],
  );
}

/** New dinners for the week, with their list and their one line in the chat. */
async function insertDinners(tx: Queryable, ask: Sharing): Promise<void> {
  const id = randomUUID();
  await tx.query(
    `INSERT INTO group_dinners (id, group_id, week_monday, member_id, content, written_by, shared_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)`,
    [id, ask.groupId, ask.week, ask.memberId, JSON.stringify(ask.content), ask.by, ask.at],
  );
  for (const [place, line] of ownLinesOf(ask.content).entries()) await insertLine(tx, id, place, line, null);
  await writeLine(tx, ask);
}

/** The caller's dinners in the place of those there: the same row, so its id and what people added stay.
 * Another person's line gives way to one in the caller's name, so the line and the week always agree on
 * who shared, who may see it and with whom it goes; the caller's own line stays as it is. */
async function replaceDinners(tx: Queryable, ask: Sharing, { id, member_id: sharerId }: Head): Promise<void> {
  if (sharerId !== ask.memberId) {
    await takeBackLine(tx, ask, ask.at);
    await writeLine(tx, ask);
  }
  const plan = replacementOf(await linesOf(tx, id), ownLinesOf(ask.content));
  await tx.query('UPDATE group_dinners SET member_id = $2, content = $3::jsonb, written_by = $4, shared_at = $5 WHERE id = $1', [
    id,
    ask.memberId,
    JSON.stringify(ask.content),
    ask.by,
    ask.at,
  ]);
  await tx.query('DELETE FROM group_dinner_items WHERE id = ANY($1::uuid[])', [[...plan.gone]]);
  for (const { id: lineId, place } of plan.moved) await tx.query('UPDATE group_dinner_items SET place = $2 WHERE id = $1', [lineId, place]);
  for (const { place, line } of plan.fresh) await insertLine(tx, id, place, line, null);
}

const share = (db: Db, ask: Sharing) =>
  inSeat(db, ask, async (tx, role) => {
    const head = await headOf(tx, ask);
    if (head === null) await insertDinners(tx, ask);
    else if (!ask.replace) return 'already_shared';
    else if (head.member_id !== ask.memberId && role !== 'owner') return 'not_yours';
    else await replaceDinners(tx, ask, head);
    await tell(tx, ask.groupId);
    return 'shared';
  });

const takeBack = (db: Db, ask: Reading & Readonly<{ at: Date }>) =>
  onDinners(db, ask, async (tx, head, role) => {
    if (head.member_id !== ask.memberId && role !== 'owner') return 'not_yours';
    await tx.query('DELETE FROM group_dinners WHERE id = $1', [head.id]);
    await takeBackLine(tx, ask, ask.at);
    await tell(tx, ask.groupId);
    return 'done';
  });

const Counted = z.object({ added: z.number().int(), next: z.number().int() });

const add = (db: Db, ask: Reading & Readonly<{ added: Added }>) =>
  onDinners(db, ask, async (tx, head) => {
    const counted = await tx.query(
      `SELECT (count(*) FILTER (WHERE member_id IS NOT NULL))::int AS added, coalesce(max(place) + 1, 0)::int AS next
         FROM group_dinner_items WHERE dinners_id = $1`,
      [head.id],
    );
    const { added, next } = Counted.parse(counted.rows[0]);
    if (added >= ADDED_MAX) return 'full';
    const line = await insertLine(tx, head.id, next, ask.added, ask.memberId);
    await tell(tx, ask.groupId);
    return { line };
  });

/** A line of these dinners the caller reads, or null. */
async function lineOf(tx: Queryable, dinnersId: string, itemId: string, apart: Apart): Promise<SharedLine | null> {
  const found = await tx.query(`SELECT ${LINE_COLUMNS} FROM group_dinner_items WHERE id = $1 AND dinners_id = $2`, [itemId, dinnersId]);
  if (found.rows[0] === undefined) return null;
  const line = LineRow.parse(found.rows[0]);
  return readsLine(line, apart) ? line : null;
}

/** The latest `at` wins. A line ticked already keeps who ticked it first, or no name once they have gone. */
const TICK = `UPDATE group_dinner_items
    SET ticked_by = CASE WHEN NOT $2::boolean THEN NULL WHEN ticked THEN ticked_by ELSE $3::uuid END, ticked = $2::boolean, tick_at = $4
  WHERE id = $1 RETURNING ${LINE_COLUMNS}`;

const tick = (db: Db, ask: Tick) =>
  onDinners(db, ask, async (tx, head) => {
    const line = await lineOf(tx, head.id, ask.itemId, ask.apart);
    if (line === null) return 'no_item';
    if (line.tickAt !== null && ask.at < line.tickAt) return { line };
    const written = await tx.query(TICK, [line.id, ask.ticked, ask.memberId, ask.at]);
    await tell(tx, ask.groupId);
    return { line: LineRow.parse(written.rows[0]) };
  });

/** Something added goes for its adder, the sharer or the owner; one of the dinners' own never does. */
const takeOff = (db: Db, ask: Reading & Readonly<{ itemId: string }>) =>
  onDinners(db, ask, async (tx, head, role) => {
    const line = await lineOf(tx, head.id, ask.itemId, ask.apart);
    if (line === null) return 'done';
    const may = line.addedBy === ask.memberId || head.member_id === ask.memberId || role === 'owner';
    if (line.addedBy === null || !may) return 'not_yours';
    await tx.query('DELETE FROM group_dinner_items WHERE id = $1', [line.id]);
    await tell(tx, ask.groupId);
    return 'done';
  });

/** The first Monday still kept on the day `today`. */
const firstKept = (today: string): string => addDays(today, -(DAYS_TO_SUNDAY + GROUP_DINNERS_KEPT_DAYS));

const ZoneRow = z.object({ group_id: z.string(), time_zone: z.string() });
const WeekRow = z.object({ week: z.string() });

async function deleteOld(db: Db, now: Date): Promise<number> {
  // A day after UTC's is the latest any clock reads: no group's due dinners are missed.
  const latest = firstKept(addDays(now.toISOString().slice(0, 10), 1));
  const due = await db.query(
    `SELECT DISTINCT d.group_id, g.time_zone FROM group_dinners d JOIN groups g ON g.id = d.group_id WHERE d.week_monday < $1`,
    [latest],
  );
  let count = 0;
  for (const row of due.rows) {
    const group = ZoneRow.parse(row);
    count += await db.transaction(async (tx) => {
      await lockLines(tx, group.group_id); // as every write here, so none lands on a list half gone
      const deleted = await tx.query('DELETE FROM group_dinners WHERE group_id = $1 AND week_monday < $2 RETURNING week_monday::text AS week', [
        group.group_id,
        firstKept(localDateOf(now, group.time_zone)),
      ]);
      for (const { week } of deleted.rows.map((one) => WeekRow.parse(one))) await takeBackLine(tx, { groupId: group.group_id, week }, now);
      if (deleted.rows.length > 0) await tell(tx, group.group_id);
      return deleted.rows.length;
    });
  }
  return count;
}

export function createGroupDinnerStore(db: Db): GroupDinnerStore {
  return Object.freeze({
    read: (groupId: string, week: string) => read(db, groupId, week),
    byId: (groupId: string, id: string) => dinnersWhere(db, 'd.id = $2', [groupId, id]),
    share: (ask: Sharing) => share(db, ask),
    takeBack: (ask: Reading & Readonly<{ at: Date }>) => takeBack(db, ask),
    add: (ask: Reading & Readonly<{ added: Added }>) => add(db, ask),
    tick: (ask: Tick) => tick(db, ask),
    takeOff: (ask: Reading & Readonly<{ itemId: string }>) => takeOff(db, ask),
    deleteOld: (now: Date) => deleteOld(db, now),
  });
}
