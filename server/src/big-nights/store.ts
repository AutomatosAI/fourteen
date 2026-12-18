// Big nights told to a group (migrations/1797724800001_fourteen-week-plan-and-big-nights.sql;
// docs/api.md, "Big nights"). A night is its row and its `big_night` line, written and taken back
// together. One a person a date: telling another group about the same date takes it back from the
// first. A night kept to oneself never reaches the server. Every row read is checked with zod; every
// statement is parameterised.
//
// A write takes every one of the person's groups' locks in group id order (each group's lines, then
// the member's row: groups/current-member.ts), so two nights told at once to two groups for one date
// never both stand. A night goes two days after its date: its line becomes a tombstone, as an old
// plan's does (plans/store.ts).

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { BIG_NIGHT_KINDS, type BigNightKind } from '../chat/ahead-data.js';
import { lockLines, NEXT_SEQ } from '../chat/events-store.js';
import { inEveryGroup, MembershipEnded, type GroupTarget } from '../groups/current-member.js';
import type { Db, Queryable } from '../people/db.js';
import { isPersonId, type PersonId } from '../people/ids.js';

/** A night to tell: whose, which of their groups, its date and its kind. */
export type Night = GroupTarget & Readonly<{ personId: PersonId; date: string; kind: BigNightKind }>;

/** A night told to a group, by memberId. */
export type ToldNight = Readonly<{ memberId: string; date: string; kind: BigNightKind }>;

/** A person's own told night: which of their groups knows, and that group's clock. */
export type OwnNight = Readonly<{ date: string; kind: BigNightKind; groupId: string; zone: string }>;

/** A night whose 16:00 push has not been claimed, for the job. */
export type UnpushedNight = Readonly<{
  memberId: string;
  groupId: string;
  personId: PersonId;
  zone: string;
  date: string;
  toldAt: Date;
  lineId: string;
}>;

/** A group with a big night's line old enough that its own clock may let it go. */
export type OldNights = Readonly<{ groupId: string; zone: string }>;

export interface BigNightStore {
  /** Tells the group, changing the night in place when that group knew of it already. Throws
   * MembershipEnded when the person has left the group. */
  tell(night: Night, at: Date): Promise<void>;
  /** Takes the person's night of a date back, whichever of their groups it was told to. */
  takeBack(targets: readonly GroupTarget[], date: string, at: Date): Promise<void>;
  /** The dates of the person's told nights, from a date to a date, in any of their groups. */
  datesOf(personId: PersonId, from: string, to: string): Promise<string[]>;
  /** The person's told night on a date, in any of their groups, or null. */
  nightOn(personId: PersonId, date: string): Promise<BigNightKind | null>;
  /** Every told night of the person's still held, in date order, in any of their groups. */
  ownOf(personId: PersonId): Promise<OwnNight[]>;
  /** The nights told to a group, from a date to a date, in date order. */
  toldIn(groupId: string, from: string, to: string): Promise<ToldNight[]>;
  /** The nights from a date to a date not pushed yet, but of a person whose delete all has begun. */
  unpushed(from: string, to: string): Promise<UnpushedNight[]>;
  /** Claims a night's push, once: whether this call took it. */
  claimPush(memberId: string, date: string, at: Date): Promise<boolean>;
  /** The groups holding a night (or its line, taken back) up to `date`. */
  groupsWithNightsUpTo(date: string): Promise<OldNights[]>;
  /** Deletes a group's nights up to `date`, their lines with them: how many lines. */
  forgetUpTo(groupId: string, date: string, at: Date): Promise<number>;
}

const KIND = z.enum(BIG_NIGHT_KINDS);
const LineRow = z.object({ line_id: z.string() });
const HeldRow = LineRow.extend({ kind: KIND });
const IdRow = z.object({ id: z.string() });
const MemberRow = z.object({ id: z.string(), group_id: z.string() });
const KindRow = z.object({ kind: KIND });
const DayRow = z.object({ day: z.string() });
const ToldRow = z.object({ member_id: z.string(), day: z.string(), kind: KIND });
const OwnRow = z.object({ day: z.string(), kind: KIND, group_id: z.string(), time_zone: z.string() });
const UnpushedRow = z.object({
  member_id: z.string(),
  group_id: z.string(),
  person_id: z.string().refine(isPersonId),
  time_zone: z.string(),
  day: z.string(),
  told_at: z.date(),
  line_id: z.string(),
});
const GroupRow = z.object({ group_id: z.string(), time_zone: z.string() });

/** The person's current memberships ($1 the person). */
const PERSONS = 'member_id IN (SELECT id FROM members WHERE person_id = $1 AND left_at IS NULL)';

/** Inside a transaction holding the group's lines: the member's night of a date, and its line, back. */
async function takeBackIn(tx: Queryable, memberId: string, date: string, at: Date): Promise<void> {
  const taken = await tx.query('DELETE FROM big_nights WHERE member_id = $1 AND day = $2 RETURNING line_id', [memberId, date]);
  const ids = taken.rows.map((row) => LineRow.parse(row).line_id);
  if (ids.length === 0) return;
  await tx.query(`UPDATE chat_events SET removed_at = $2, seq = ${NEXT_SEQ} WHERE id = ANY($1::uuid[]) AND removed_at IS NULL`, [ids, at]);
  await tx.query('DELETE FROM cheers WHERE event_id = ANY($1::uuid[])', [ids]);
}

/** Inside a transaction holding the group's lines and the member's row: the night told. */
async function tellIn(tx: Queryable, night: Night, at: Date): Promise<void> {
  const { memberId, groupId, date, kind } = night;
  const found = await tx.query('SELECT line_id, kind FROM big_nights WHERE member_id = $1 AND day = $2', [memberId, date]);
  const held = found.rows[0] === undefined ? null : HeldRow.parse(found.rows[0]);
  const data = JSON.stringify({ date, kind });
  if (held === null) {
    const lineId = randomUUID();
    await tx.query(
      `INSERT INTO chat_events (id, group_id, member_id, type, day, data, created_at) VALUES ($1, $2, $3, 'big_night', $4, $5, $6)`,
      [lineId, groupId, memberId, date, data, at],
    );
    await tx.query('INSERT INTO big_nights (member_id, day, kind, line_id, told_at) VALUES ($1, $2, $3, $4, $5)', [memberId, date, kind, lineId, at]);
  } else if (held.kind !== kind) {
    await tx.query('UPDATE big_nights SET kind = $3 WHERE member_id = $1 AND day = $2', [memberId, date, kind]);
    await tx.query(`UPDATE chat_events SET data = $2, seq = ${NEXT_SEQ} WHERE id = $1`, [held.line_id, data]);
  }
}

async function tell(db: Db, night: Night, at: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const found = await tx.query('SELECT id, group_id FROM members WHERE person_id = $1 AND left_at IS NULL ORDER BY group_id', [night.personId]);
    const members = found.rows.map((row) => MemberRow.parse(row));
    for (const member of members) {
      await lockLines(tx, member.group_id);
      const current = await tx.query('SELECT 1 FROM members WHERE id = $1 AND left_at IS NULL FOR UPDATE', [member.id]);
      const told = member.id === night.memberId;
      if (told && current.rows.length === 0) throw new MembershipEnded();
      if (!told && current.rows.length > 0) await takeBackIn(tx, member.id, night.date, at);
    }
    if (!members.some((member) => member.id === night.memberId)) throw new MembershipEnded();
    await tellIn(tx, night, at);
  });
}

async function unpushed(db: Db, from: string, to: string): Promise<UnpushedNight[]> {
  const found = await db.query(
    `SELECT b.member_id, m.group_id, m.person_id, g.time_zone, b.day::text AS day, b.told_at, b.line_id
       FROM big_nights b JOIN members m ON m.id = b.member_id JOIN groups g ON g.id = m.group_id JOIN people p ON p.id = m.person_id
      WHERE b.day BETWEEN $1 AND $2 AND b.pushed_at IS NULL AND m.left_at IS NULL AND p.erasing_at IS NULL
      ORDER BY b.told_at, b.member_id`,
    [from, to],
  );
  return found.rows.map((row) => {
    const parsed = UnpushedRow.parse(row);
    return {
      memberId: parsed.member_id,
      groupId: parsed.group_id,
      personId: parsed.person_id,
      zone: parsed.time_zone,
      date: parsed.day,
      toldAt: parsed.told_at,
      lineId: parsed.line_id,
    };
  });
}

/** The group's nights up to a date, and every line of one (taken back or not) as a tombstone. */
async function forgetUpTo(db: Db, groupId: string, date: string, at: Date): Promise<number> {
  return db.transaction(async (tx) => {
    await lockLines(tx, groupId);
    await tx.query('DELETE FROM big_nights b USING members m WHERE m.id = b.member_id AND m.group_id = $1 AND b.day <= $2', [groupId, date]);
    const gone = await tx.query(
      `UPDATE chat_events SET type = 'left', member_id = NULL, day = NULL, data = '{}',
              removed_at = coalesce(removed_at, $3), seq = ${NEXT_SEQ}
        WHERE group_id = $1 AND type = 'big_night' AND day <= $2 RETURNING id`,
      [groupId, date, at],
    );
    const ids = gone.rows.map((row) => IdRow.parse(row).id);
    if (ids.length > 0) await tx.query('DELETE FROM cheers WHERE event_id = ANY($1::uuid[])', [ids]);
    return ids.length;
  });
}

async function toldIn(db: Db, groupId: string, from: string, to: string): Promise<ToldNight[]> {
  const found = await db.query(
    `SELECT b.member_id, b.day::text AS day, b.kind FROM big_nights b JOIN members m ON m.id = b.member_id
      WHERE m.group_id = $1 AND m.left_at IS NULL AND b.day BETWEEN $2 AND $3 ORDER BY b.day, b.told_at, b.member_id`,
    [groupId, from, to],
  );
  return found.rows.map((row) => {
    const parsed = ToldRow.parse(row);
    return { memberId: parsed.member_id, date: parsed.day, kind: parsed.kind };
  });
}

async function ownOf(db: Db, personId: PersonId): Promise<OwnNight[]> {
  const found = await db.query(
    `SELECT b.day::text AS day, b.kind, m.group_id, g.time_zone
       FROM big_nights b JOIN members m ON m.id = b.member_id JOIN groups g ON g.id = m.group_id
      WHERE m.person_id = $1 AND m.left_at IS NULL ORDER BY b.day`,
    [personId],
  );
  return found.rows.map((row) => {
    const parsed = OwnRow.parse(row);
    return { date: parsed.day, kind: parsed.kind, groupId: parsed.group_id, zone: parsed.time_zone };
  });
}

export function createBigNightStore(db: Db): BigNightStore {
  return Object.freeze({
    tell: (night: Night, at: Date) => tell(db, night, at),
    takeBack: async (targets: readonly GroupTarget[], date: string, at: Date): Promise<void> => {
      await inEveryGroup(db, targets, (tx, target) => takeBackIn(tx, target.memberId, date, at));
    },
    datesOf: async (personId: PersonId, from: string, to: string): Promise<string[]> => {
      const found = await db.query(`SELECT day::text AS day FROM big_nights WHERE ${PERSONS} AND day BETWEEN $2 AND $3 ORDER BY day`, [personId, from, to]);
      return found.rows.map((row) => DayRow.parse(row).day);
    },
    nightOn: async (personId: PersonId, date: string): Promise<BigNightKind | null> => {
      const [row] = (await db.query(`SELECT kind FROM big_nights WHERE ${PERSONS} AND day = $2 LIMIT 1`, [personId, date])).rows;
      return row === undefined ? null : KindRow.parse(row).kind;
    },
    ownOf: (personId: PersonId) => ownOf(db, personId),
    toldIn: (groupId: string, from: string, to: string) => toldIn(db, groupId, from, to),
    unpushed: (from: string, to: string) => unpushed(db, from, to),
    claimPush: async (memberId: string, date: string, at: Date): Promise<boolean> => {
      const claimed = await db.query(
        'UPDATE big_nights SET pushed_at = $3 WHERE member_id = $1 AND day = $2 AND pushed_at IS NULL RETURNING line_id',
        [memberId, date, at],
      );
      return claimed.rows.length > 0;
    },
    groupsWithNightsUpTo: async (date: string): Promise<OldNights[]> => {
      const found = await db.query(
        `SELECT DISTINCT e.group_id, g.time_zone FROM chat_events e JOIN groups g ON g.id = e.group_id
          WHERE e.type = 'big_night' AND e.day <= $1`,
        [date],
      );
      return found.rows.map((row) => {
        const parsed = GroupRow.parse(row);
        return { groupId: parsed.group_id, zone: parsed.time_zone };
      });
    },
    forgetUpTo: (groupId: string, date: string, at: Date) => forgetUpTo(db, groupId, date, at),
  });
}
