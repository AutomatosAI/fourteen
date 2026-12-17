// The season's days in the database (migrations/1797206400002_fourteen-days.sql): a member's
// targets, dry-day answers and check-ins, every row keyed by the membership. Every row read is
// checked with zod, every statement is parameterised, and dates come back as text.
//
// A check-in is one statement: inserted when the day has none; when it has one, replaced only by a
// `health` check-in over a `manual` one, else left as it is. Two sent at once for one day make one
// row (the primary key), and the second is answered with the row the first made.
//
// Every write of a membership's rows locks the member's row and writes only while the membership
// has not ended (groups/current-member.ts): one that ended while the write was in flight throws
// MembershipEnded, and nothing is left on it.

import { z } from 'zod';

import { CURRENT_MEMBER, isCurrent, MembershipEnded } from '../groups/current-member.js';
import { previousOf, seasonsOf, type Season } from '../groups/current-season.js';
import { PERSON_GROUP_ORDER } from '../groups/several.js';
import { localDateOf } from '../scoring/calendar.js';
import type { Db } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import {
  type Answer,
  type CheckIn,
  type DryAnswer,
  type PersonRecord,
  type Shares,
  type Targets,
  type TargetsFrom,
} from '../scoring/index.js';
import { CHECK_IN_COLUMNS, CheckInRow, checkInOf, UPSERT_CHECK_IN, UpsertedRow, type CheckInOutcome } from './check-in-rows.js';
import {
  answerDryEvery,
  checkInEvery,
  deleteCheckInEvery,
  setTargetsEvery,
  type CheckInWritten,
  type DayTarget,
  type MondayTarget,
  type Session,
  type TakeBack,
} from './every-group.js';

export type DayContext = Readonly<{
  memberId: string;
  groupId: string;
  zone: string;
  /** THE current season on the group's clock (groups/current-season.ts). */
  season: Readonly<{ startsOn: string; endsOn: string }>;
  /** The season before it: its last day takes answers the morning after while no other has begun. */
  previous: Readonly<{ startsOn: string; endsOn: string }> | null;
  joinedAt: Date;
  targets: readonly TargetsFrom[];
}>;

export type { CheckInOutcome } from './check-in-rows.js';

/** A current member as the group store reads them: enough to hang their days on. */
export type MemberRef = Readonly<{ memberId: string; displayName: string; joinedAt: Date; shares?: Shares }>;

export interface DayStore {
  /** The person's first current membership (join order), its group's zone and seasons at `at`, and their targets; null in none. */
  contextOf(personId: PersonId, at: Date): Promise<DayContext | null>;
  /** Every current membership's context, in join order (docs/api.md, "More than one group"). */
  contextsOf(personId: PersonId, at: Date): Promise<DayContext[]>;
  setTargets(memberId: string, fromMonday: string, targets: Targets, at: Date): Promise<void>;
  answerDry(memberId: string, date: string, answer: Answer, at: Date): Promise<DryAnswer>;
  recordCheckIn(memberId: string, checkIn: CheckIn, at: Date): Promise<Readonly<{ outcome: CheckInOutcome; checkIn: CheckIn }>>;
  deleteCheckIn(memberId: string, date: string): Promise<void>;
  /** The member's check-in on a day, or null. */
  checkInOn(memberId: string, date: string): Promise<CheckIn | null>;
  /** The writes kept in every group of a person's that takes them (days/every-group.ts). */
  checkInEvery(targets: readonly DayTarget[], session: Session, at: Date): Promise<(CheckInWritten | null)[]>;
  deleteCheckInEvery(targets: readonly TakeBack[], at: Date): Promise<void>;
  answerDryEvery(targets: readonly DayTarget[], answer: Answer, at: Date): Promise<void>;
  setTargetsEvery(targets: readonly MondayTarget[], set: Targets, at: Date): Promise<void>;
  /** Every current member's records, in the order given. */
  recordsOf(groupId: string, members: readonly MemberRef[]): Promise<PersonRecord[]>;
  /** One membership's records. */
  recordOf(member: MemberRef): Promise<PersonRecord>;
  /** The records of members of any groups between two dates, in one read of each table however many
   * they are: what a league's teams are scored by (leagues/score.ts). */
  recordsBetween(members: readonly MemberRef[], from: string, to: string): Promise<PersonRecord[]>;
}

const ContextRow = z.object({
  member_id: z.string(),
  group_id: z.string(),
  time_zone: z.string(),
  joined_at: z.date(),
});
const TargetsRow = z.object({ member_id: z.string(), from_monday: z.string(), sessions_a_week: z.number().int(), dry: z.boolean() });
const DryRow = z.object({ member_id: z.string(), day: z.string(), answer: z.enum(['dry', 'drink']), answered_at: z.date() });

/** A row lost to a delete between the insert and the read is tried once more, then refused. */
const CHECK_IN_ATTEMPTS = 2;

export class CheckInLost extends Error {
  constructor() {
    super('The check-in could not be written.');
    this.name = 'CheckInLost';
  }
}

function targetsOf(row: z.infer<typeof TargetsRow>): TargetsFrom {
  return { fromMonday: row.from_monday, sessionsAWeek: row.sessions_a_week, dry: row.dry };
}

const datesOf = (season: Season): Readonly<{ startsOn: string; endsOn: string }> => ({
  startsOn: season.startsOn,
  endsOn: season.endsOn,
});

async function contextIn(db: Db, row: z.infer<typeof ContextRow>, at: Date): Promise<DayContext> {
  const seasons = await seasonsOf(db, row.group_id, localDateOf(at, row.time_zone));
  const previous = previousOf(seasons);
  const targets = await db.query(
    'SELECT member_id, from_monday::text AS from_monday, sessions_a_week, dry FROM member_targets WHERE member_id = $1',
    [row.member_id],
  );
  return {
    memberId: row.member_id,
    groupId: row.group_id,
    zone: row.time_zone,
    season: datesOf(seasons.current),
    previous: previous === null ? null : datesOf(previous),
    joinedAt: row.joined_at,
    targets: targets.rows.map((target) => targetsOf(TargetsRow.parse(target))),
  };
}

async function contextsOf(db: Db, personId: PersonId, at: Date): Promise<DayContext[]> {
  const found = await db.query(
    `SELECT m.id AS member_id, m.group_id, g.time_zone, m.joined_at
       FROM members m JOIN groups g ON g.id = m.group_id
      WHERE m.person_id = $1 AND m.left_at IS NULL
      ORDER BY ${PERSON_GROUP_ORDER}`,
    [personId],
  );
  return Promise.all(found.rows.map((row) => contextIn(db, ContextRow.parse(row), at)));
}

async function contextOf(db: Db, personId: PersonId, at: Date): Promise<DayContext | null> {
  const [first] = await contextsOf(db, personId, at);
  return first ?? null;
}

async function recordCheckIn(
  db: Db,
  memberId: string,
  checkIn: CheckIn,
  at: Date,
  attempt = 1,
): Promise<Readonly<{ outcome: CheckInOutcome; checkIn: CheckIn }>> {
  const params = [memberId, checkIn.date, checkIn.startedAt, checkIn.minutes, checkIn.type, checkIn.source, at];
  const [written] = (await db.query(UPSERT_CHECK_IN, params)).rows;
  if (written !== undefined) {
    const parsed = UpsertedRow.parse(written);
    return { outcome: parsed.inserted ? 'created' : 'replaced', checkIn: checkInOf(parsed) };
  }
  const [kept] = (
    await db.query(`SELECT ${CHECK_IN_COLUMNS} FROM check_ins WHERE member_id = $1 AND day = $2`, [memberId, checkIn.date])
  ).rows;
  if (kept !== undefined) return { outcome: 'kept', checkIn: checkInOf(CheckInRow.parse(kept)) };
  if (!(await isCurrent(db, memberId))) throw new MembershipEnded();
  if (attempt >= CHECK_IN_ATTEMPTS) throw new CheckInLost();
  return recordCheckIn(db, memberId, checkIn, at, attempt + 1);
}

function byMember<T extends Readonly<{ member_id: string }>>(rows: readonly T[], memberId: string): T[] {
  return rows.filter((row) => row.member_id === memberId);
}

/** Which members' rows a read takes: a group's current members, one membership, or a list of them;
 * and, when it names them, which days. */
type Scope = Readonly<{ where: string; param: string | readonly string[]; days?: Readonly<{ from: string; to: string }> }>;

const groupScope = (groupId: string): Scope => ({
  where: 'member_id IN (SELECT id FROM members WHERE group_id = $1 AND left_at IS NULL)',
  param: groupId,
});
const memberScope = (memberId: string): Scope => ({ where: 'member_id = $1', param: memberId });

async function recordsOf(db: Db, scope: Scope, members: readonly MemberRef[]): Promise<PersonRecord[]> {
  const { days } = scope;
  const dayWhere = days === undefined ? scope.where : `${scope.where} AND day BETWEEN $2::date AND $3::date`;
  const dayParams = days === undefined ? [scope.param] : [scope.param, days.from, days.to];
  const [targets, dry, checkIns] = await Promise.all([
    db.query(
      `SELECT member_id, from_monday::text AS from_monday, sessions_a_week, dry FROM member_targets WHERE ${scope.where}`,
      [scope.param],
    ),
    db.query(`SELECT member_id, day::text AS day, answer, answered_at FROM dry_days WHERE ${dayWhere}`, dayParams),
    db.query(`SELECT ${CHECK_IN_COLUMNS} FROM check_ins WHERE ${dayWhere}`, dayParams),
  ]);
  const targetRows = targets.rows.map((row) => TargetsRow.parse(row));
  const dryRows = dry.rows.map((row) => DryRow.parse(row));
  const checkInRows = checkIns.rows.map((row) => CheckInRow.parse(row));
  return members.map((member) => ({
    ...member,
    targets: byMember(targetRows, member.memberId).map(targetsOf),
    dry: new Map(byMember(dryRows, member.memberId).map((row) => [row.day, { answer: row.answer, answeredAt: row.answered_at }])),
    checkIns: new Map(byMember(checkInRows, member.memberId).map((row) => [row.day, checkInOf(row)])),
  }));
}

/** One membership's record: what GET /v1/me/days reads, without the rest of the group's rows. */
async function recordOf(db: Db, member: MemberRef): Promise<PersonRecord> {
  const [record] = await recordsOf(db, memberScope(member.memberId), [member]);
  if (record === undefined) throw new Error('A record was asked for and none was made.');
  return record;
}

async function recordsBetween(db: Db, members: readonly MemberRef[], from: string, to: string): Promise<PersonRecord[]> {
  if (members.length === 0) return [];
  const param = members.map((member) => member.memberId);
  return recordsOf(db, { where: 'member_id = ANY($1::uuid[])', param, days: { from, to } }, members);
}

/** A write through CURRENT_MEMBER that wrote no row: the membership has ended. */
async function written(query: Promise<Readonly<{ rows: readonly unknown[] }>>): Promise<void> {
  if ((await query).rows.length === 0) throw new MembershipEnded();
}

export function createDayStore(db: Db): DayStore {
  return Object.freeze({
    contextOf: (personId: PersonId, at: Date) => contextOf(db, personId, at),
    contextsOf: (personId: PersonId, at: Date) => contextsOf(db, personId, at),
    setTargets: async (memberId: string, fromMonday: string, targets: Targets, at: Date): Promise<void> => {
      await written(
        db.query(
          `${CURRENT_MEMBER}
           INSERT INTO member_targets (member_id, from_monday, sessions_a_week, dry, set_at)
           SELECT current.id, $2::date, $3::int, $4::boolean, $5::timestamptz FROM current
           ON CONFLICT (member_id, from_monday)
           DO UPDATE SET sessions_a_week = EXCLUDED.sessions_a_week, dry = EXCLUDED.dry, set_at = EXCLUDED.set_at
           RETURNING member_id`,
          [memberId, fromMonday, targets.sessionsAWeek, targets.dry, at],
        ),
      );
    },
    answerDry: async (memberId: string, date: string, answer: Answer, at: Date): Promise<DryAnswer> => {
      await written(
        db.query(
          `${CURRENT_MEMBER}
           INSERT INTO dry_days (member_id, day, answer, answered_at)
           SELECT current.id, $2::date, $3::text, $4::timestamptz FROM current
           ON CONFLICT (member_id, day) DO UPDATE SET answer = EXCLUDED.answer, answered_at = EXCLUDED.answered_at
           RETURNING member_id`,
          [memberId, date, answer, at],
        ),
      );
      return { answer, answeredAt: at };
    },
    recordCheckIn: (memberId: string, checkIn: CheckIn, at: Date) => recordCheckIn(db, memberId, checkIn, at),
    deleteCheckIn: async (memberId: string, date: string): Promise<void> => {
      await db.query('DELETE FROM check_ins WHERE member_id = $1 AND day = $2', [memberId, date]);
    },
    checkInOn: async (memberId: string, date: string): Promise<CheckIn | null> => {
      const [row] = (await db.query(`SELECT ${CHECK_IN_COLUMNS} FROM check_ins WHERE member_id = $1 AND day = $2`, [memberId, date])).rows;
      return row === undefined ? null : checkInOf(CheckInRow.parse(row));
    },
    checkInEvery: (targets: readonly DayTarget[], session: Session, at: Date) => checkInEvery(db, targets, session, at),
    deleteCheckInEvery: (targets: readonly TakeBack[], at: Date) => deleteCheckInEvery(db, targets, at),
    answerDryEvery: (targets: readonly DayTarget[], answer: Answer, at: Date) => answerDryEvery(db, targets, answer, at),
    setTargetsEvery: (targets: readonly MondayTarget[], set: Targets, at: Date) => setTargetsEvery(db, targets, set, at),
    recordsOf: (groupId: string, members: readonly MemberRef[]) => recordsOf(db, groupScope(groupId), members),
    recordOf: (member: MemberRef) => recordOf(db, member),
    recordsBetween: (members: readonly MemberRef[], from: string, to: string) => recordsBetween(db, members, from, to),
  });
}
