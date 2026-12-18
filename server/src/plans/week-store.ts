// The week plan (migrations/1797724800001_fourteen-week-plan-and-big-nights.sql; docs/api.md, "The
// week plan"). A day of it is in one of two places, never both: its `plan` line once it is today or
// tomorrow on the group's clock (plans/store.ts), a row in week_plans until then. Every row read is
// checked with zod; every statement is parameterised.
//
// A week is kept in each of a person's groups that takes it, in one transaction, each group under its
// lines lock and its member's row (inEveryGroup). Keeping a week is the whole of it from today on:
// what it leaves out goes, a day that has not become a plan in silence, a plan as DELETE /v1/plans
// does. Keeping the same week twice changes nothing.
//
// The job turns a day into its plan under the same locks, by deleting the row: the delete is the
// claim, so two servers, or a job run twice, make one plan.

import { z } from 'zod';

import { PlanData } from '../chat/event-data.js';
import { inEveryGroup, type GroupTarget } from '../groups/current-member.js';
import { PERSON_GROUP_ORDER } from '../groups/several.js';
import type { Db, Queryable } from '../people/db.js';
import { isPersonId, type PersonId } from '../people/ids.js';
import { addDays } from '../scoring/calendar.js';
import { putIn, removeIn, type PlanWritten } from './store.js';
import { LAST_OF_WEEK, weekLineBackIn, weekLineIn } from './week-line.js';

/** A group that takes a week: its today, the week's Monday and the days of it that are still open there. */
export type WeekTarget = GroupTarget & Readonly<{ today: string; week: string; days: readonly PlanData[] }>;

/** A member's day in a group. */
export type MemberDay = Readonly<{ memberId: string; data: PlanData }>;

/** A day of the person's own, in one of their groups; `plan`: it is a plan already. */
export type OwnDay = Readonly<{ groupId: string; data: PlanData; plan: boolean }>;

/** A day waiting to become a plan, for the job. */
export type WaitingDay = GroupTarget & Readonly<{ personId: PersonId; zone: string; date: string }>;

export interface WeekPlanStore {
  /** Keeps the week in each group: what was written as tomorrow's plan there, null when tomorrow is
   * not in it, or for a group passed over. Throws MembershipEnded when every membership has ended. */
  keepEvery(targets: readonly WeekTarget[], at: Date): Promise<(PlanWritten | null)[]>;
  /** A plan made for a day by itself, in the groups where the day still waits: the row follows it. */
  follow(memberIds: readonly string[], data: PlanData): Promise<void>;
  /** The group's days that are not plans yet, from a date to a date. */
  waitingIn(groupId: string, from: string, to: string): Promise<MemberDay[]>;
  /** The person's own days in every current group of theirs, joined first first. */
  ownDays(personId: PersonId, from: string, to: string): Promise<OwnDay[]>;
  /** Every day waiting up to `day`, but of a person whose delete all has begun. */
  waitingUpTo(day: string): Promise<WaitingDay[]>;
  /** Turns the day into its plan in each group where it still waits: null where it does not. */
  turnEvery(targets: readonly GroupTarget[], day: string, at: Date): Promise<(PlanWritten | null)[]>;
  /** Deletes a day gone by that never became a plan. */
  drop(memberIds: readonly string[], day: string): Promise<void>;
}

const DayRow = z.object({ member_id: z.string(), day: z.string(), part: z.string(), type: z.string().nullable() });
const OwnRow = z.object({ group_id: z.string(), day: z.string(), part: z.string(), type: z.string().nullable(), plan: z.boolean() });
const WaitingRow = z.object({
  member_id: z.string(),
  group_id: z.string(),
  person_id: z.string().refine(isPersonId),
  time_zone: z.string(),
  day: z.string(),
});
const StandingRow = z.object({ id: z.string(), data: PlanData });
type Standing = z.infer<typeof StandingRow>;

const dataOf = (row: Readonly<{ day: string; part: string; type: string | null }>): PlanData =>
  PlanData.parse({ date: row.day, part: row.part, type: row.type });

const sameAs = (a: PlanData, b: PlanData): boolean => a.part === b.part && a.type === b.type;

/** The member's plans standing from a date to a date. */
async function standingIn(tx: Queryable, memberId: string, from: string, to: string): Promise<Standing[]> {
  const found = await tx.query(
    `SELECT id, data FROM chat_events WHERE member_id = $1 AND type = 'plan' AND removed_at IS NULL AND day BETWEEN $2 AND $3`,
    [memberId, from, to],
  );
  return found.rows.map((row) => StandingRow.parse(row));
}

/** Inside keepEvery: one day of the week, as a row while it is later than tomorrow, else as its plan
 * (`held`: the plan standing for it). A plan that stays as it is is not written again, so nobody's
 * next poll brings it back. */
async function dayIn(tx: Queryable, target: WeekTarget, data: PlanData, held: Standing | undefined, at: Date): Promise<PlanWritten | null> {
  const { groupId, memberId, today } = target;
  if (held !== undefined && sameAs(held.data, data)) return { lineId: held.id, created: false };
  if (held !== undefined || data.date <= addDays(today, 1)) return putIn(tx, groupId, memberId, data, at);
  await tx.query('INSERT INTO week_plans (member_id, day, part, type) VALUES ($1, $2, $3, $4)', [memberId, data.date, data.part, data.type]);
  return null;
}

/** Inside keepEvery: the week in one group. */
async function keepIn(tx: Queryable, target: WeekTarget, at: Date): Promise<PlanWritten | null> {
  const { groupId, memberId, today, week, days } = target;
  const from = week > today ? week : today;
  const to = addDays(week, LAST_OF_WEEK);
  const standing = await standingIn(tx, memberId, from, to);
  await tx.query('DELETE FROM week_plans WHERE member_id = $1 AND day BETWEEN $2 AND $3', [memberId, from, to]);
  let written: PlanWritten | null = null;
  for (const data of days) {
    const plan = await dayIn(tx, target, data, standing.find((one) => one.data.date === data.date), at);
    if (data.date === addDays(today, 1)) written = plan;
  }
  if (days.length > 0) await weekLineIn(tx, groupId, memberId, week, at);
  const kept = new Set(days.map((data) => data.date));
  for (const one of standing.filter((plan) => !kept.has(plan.data.date))) await removeIn(tx, memberId, one.data.date, at);
  if (days.length === 0) await weekLineBackIn(tx, memberId, week, at);
  return written;
}

/** Inside turnEvery: the row deleted is the claim, and its plan. */
async function turnIn(tx: Queryable, target: GroupTarget, day: string, at: Date): Promise<PlanWritten | null> {
  const claimed = await tx.query('DELETE FROM week_plans WHERE member_id = $1 AND day = $2 RETURNING member_id, day::text AS day, part, type', [
    target.memberId,
    day,
  ]);
  const [row] = claimed.rows;
  return row === undefined ? null : putIn(tx, target.groupId, target.memberId, dataOf(DayRow.parse(row)), at);
}

async function waitingIn(db: Db, groupId: string, from: string, to: string): Promise<MemberDay[]> {
  const found = await db.query(
    `SELECT w.member_id, w.day::text AS day, w.part, w.type FROM week_plans w JOIN members m ON m.id = w.member_id
      WHERE m.group_id = $1 AND m.left_at IS NULL AND w.day BETWEEN $2 AND $3 ORDER BY w.day, w.member_id`,
    [groupId, from, to],
  );
  return found.rows.map((row) => {
    const parsed = DayRow.parse(row);
    return { memberId: parsed.member_id, data: dataOf(parsed) };
  });
}

async function ownDays(db: Db, personId: PersonId, from: string, to: string): Promise<OwnDay[]> {
  const found = await db.query(
    `SELECT m.group_id, d.day::text AS day, d.part, d.type, d.plan
       FROM members m JOIN (
         SELECT member_id, day, part, type, false AS plan FROM week_plans WHERE day BETWEEN $2 AND $3
         UNION ALL
         SELECT member_id, day, data ->> 'part', data ->> 'type', true FROM chat_events
          WHERE type = 'plan' AND removed_at IS NULL AND day BETWEEN $2 AND $3) d ON d.member_id = m.id
      WHERE m.person_id = $1 AND m.left_at IS NULL
      ORDER BY ${PERSON_GROUP_ORDER}, d.day`,
    [personId, from, to],
  );
  return found.rows.map((row) => {
    const parsed = OwnRow.parse(row);
    return { groupId: parsed.group_id, data: dataOf(parsed), plan: parsed.plan };
  });
}

async function waitingUpTo(db: Db, day: string): Promise<WaitingDay[]> {
  const found = await db.query(
    `SELECT w.member_id, m.group_id, m.person_id, g.time_zone, w.day::text AS day
       FROM week_plans w JOIN members m ON m.id = w.member_id JOIN groups g ON g.id = m.group_id JOIN people p ON p.id = m.person_id
      WHERE w.day <= $1 AND m.left_at IS NULL AND p.erasing_at IS NULL
      ORDER BY m.person_id, w.day, ${PERSON_GROUP_ORDER}`,
    [day],
  );
  return found.rows.map((row) => {
    const parsed = WaitingRow.parse(row);
    return { memberId: parsed.member_id, groupId: parsed.group_id, personId: parsed.person_id, zone: parsed.time_zone, date: parsed.day };
  });
}

export function createWeekPlanStore(db: Db): WeekPlanStore {
  return Object.freeze({
    keepEvery: (targets: readonly WeekTarget[], at: Date) => inEveryGroup(db, targets, (tx, target) => keepIn(tx, target, at)),
    follow: async (memberIds: readonly string[], data: PlanData): Promise<void> => {
      if (memberIds.length === 0) return;
      await db.query('UPDATE week_plans SET part = $3, type = $4 WHERE member_id = ANY($1::uuid[]) AND day = $2', [
        [...memberIds],
        data.date,
        data.part,
        data.type,
      ]);
    },
    waitingIn: (groupId: string, from: string, to: string) => waitingIn(db, groupId, from, to),
    ownDays: (personId: PersonId, from: string, to: string) => ownDays(db, personId, from, to),
    waitingUpTo: (day: string) => waitingUpTo(db, day),
    turnEvery: (targets: readonly GroupTarget[], day: string, at: Date) =>
      inEveryGroup(db, targets, (tx, target) => turnIn(tx, target, day, at)),
    drop: async (memberIds: readonly string[], day: string): Promise<void> => {
      await db.query('DELETE FROM week_plans WHERE member_id = ANY($1::uuid[]) AND day = $2', [[...memberIds], day]);
    },
  });
}
