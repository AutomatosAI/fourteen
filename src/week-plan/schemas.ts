// What the server answers about a week plan (docs/api.md, The week plan), parsed with zod at the
// boundary. The person's own days are read strictly: keeping a week sends all of it back, so a day
// this version cannot read must fail the read, never vanish and be taken away. A day's type it does
// not know reads as none. The group's week is leaner: a member's row that cannot be read is left
// out, and a day with nobody left in it goes too. Pure.

import { z } from 'zod';

import { MemberRefSchema } from '../group/member-ref';
import { GROUP_MOST } from '../group/schemas';
import { CheckInTypeSchema, DaySchema, PlanPartSchema } from '../today/schemas';

const DAYS_A_WEEK = 7;

export const PlannedDaySchema = z.object({
  date: DaySchema,
  part: PlanPartSchema,
  type: CheckInTypeSchema.nullable().catch(null),
});
/** One session ahead: when, and what if the person said. */
export type PlannedDay = Readonly<z.infer<typeof PlannedDaySchema>>;

/** `{ week, days }`: the proposal's answer, and a kept week's. */
export const WeekDaysSchema = z.object({
  week: DaySchema,
  days: z.array(PlannedDaySchema).max(DAYS_A_WEEK),
});
export type WeekDays = Readonly<{ week: string; days: readonly PlannedDay[] }>;

export const TogetherMemberSchema = z.object({
  member: MemberRefSchema,
  part: PlanPartSchema,
  type: CheckInTypeSchema.nullable().catch(null),
});
export type TogetherMember = Readonly<z.infer<typeof TogetherMemberSchema>>;

/** A day somebody in the group is in, and who. */
export type TogetherDay = Readonly<{ date: string; members: readonly TogetherMember[] }>;

const TogetherDaySchema = z
  .object({ date: DaySchema, members: z.array(z.unknown()).max(GROUP_MOST) })
  .transform(({ date, members }): TogetherDay => ({
    date,
    members: members.flatMap((value) => {
      const read = TogetherMemberSchema.safeParse(value);
      return read.success ? [read.data] : [];
    }),
  }));

const TogetherSchema = z
  .array(z.unknown())
  .max(DAYS_A_WEEK)
  .transform((values) =>
    values.flatMap((value) => {
      const read = TogetherDaySchema.safeParse(value);
      return read.success && read.data.members.length > 0 ? [read.data] : [];
    }),
  );

export const WeekPlanSchema = WeekDaysSchema.extend({ together: TogetherSchema });
export type WeekPlan = WeekDays & Readonly<{ together: readonly TogetherDay[] }>;
