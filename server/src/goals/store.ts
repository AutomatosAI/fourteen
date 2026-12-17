// The group's goal and the one figure a member may add to it (docs/api.md, "The group's goal";
// migrations/1797724800002_fourteen-leagues-and-goal.sql). Every row read is checked with zod; every
// statement is parameterised.
//
// A goal belongs to THE current season of its group (groups/current-season.ts): when the next one
// begins it is the goal no longer, and its figures are nobody's. What a group is told is the total and
// how many add to it, of its current members who have not stepped back: never whose figure is what.
//
// The figures follow the goal's money: a goal set again in another one deletes them, as a
// figure in pounds is no part of a total in euros. The same money keeps them.
//
// A goal is reached once: `reached_at` is marked with the `goal_reached` line, so a total that falls
// under the figure and passes it again writes no second line; only another figure to reach (or other
// money) starts it again. It is looked at when a figure is sent and when the goal is set, under the
// group's lines (chat/events-store.ts lockLines), so two members passing it at once write one line.
// A member coming back from Step back moves the total and writes nothing: the next figure sent does.
//
// Locks, in the order of groups/current-member.ts: the group's row, its lines, the member's row.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import { lockLines } from '../chat/events-store.js';
import { lockCurrent } from '../groups/current-member.js';
import { groupTodayOf, seasonsOf } from '../groups/current-season.js';
import { holdGroup, ownerRefusal } from '../groups/owner-now.js';
import type { Db, Queryable } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import { GoalRefusal } from './refusal.js';
import { CURRENCIES, type Currency, type NewGoal, type SentShare } from './schemas.js';

/** A goal and its figures are kept this many days after its season, or after a figure last moved. */
export const GOAL_KEPT_DAYS = 30;

export type Goal = Readonly<{ title: string; currency: Currency; target: number | null; total: number; adding: number }>;

/** The owner changing their group's goal, and when. */
export type GoalAsker = Readonly<{ groupId: string; personId: PersonId; at: Date }>;
export type Sharer = Readonly<{ groupId: string; memberId: string; at: Date }>;

export interface GoalStore {
  /** The season's goal as the group sees it, or null. */
  goalOf(seasonId: string): Promise<Goal | null>;
  /** Sets or changes the current season's goal. Throws a GoalRefusal. */
  set(asker: GoalAsker, goal: NewGoal): Promise<void>;
  /** Deletes it with its figures; nothing to do when there is none. Throws a GoalRefusal. */
  remove(asker: GoalAsker): Promise<void>;
  /** Keeps the member's figure: with `start` it turns adding on, without it only a figure that is on is
   * changed. Throws a GoalRefusal, or MembershipEnded. */
  share(sharer: Sharer, sent: SentShare): Promise<void>;
  /** The member's figure goes at once. */
  stopSharing(memberId: string): Promise<void>;
  /** Whether the member adds to the season's goal. */
  sharesIn(memberId: string, seasonId: string): Promise<boolean>;
  /** Deletes the goals a group has moved on from, or whose time is up: how many. */
  expire(at: Date): Promise<number>;
}

const GoalRow = z.object({
  title: z.string(),
  currency: z.enum(CURRENCIES),
  target: z.number().int().nullable(),
  reached: z.boolean(),
  total: z.number().int(),
  adding: z.number().int(),
});
type Read = z.infer<typeof GoalRow>;

/** The goal with the total and the number of the members the group sees in it. */
const GOAL = `
  SELECT g.title, g.currency, g.target, (g.reached_at IS NOT NULL) AS reached,
         coalesce(sum(s.amount), 0)::int AS total, count(s.member_id)::int AS adding
    FROM group_goals g
    LEFT JOIN (goal_shares s JOIN members m ON m.id = s.member_id AND m.left_at IS NULL AND m.stepped_back_at IS NULL
                             JOIN people p ON p.id = m.person_id AND p.erasing_at IS NULL) ON s.season_id = g.season_id
   WHERE g.season_id = $1
   GROUP BY g.season_id`;

async function readGoal(q: Queryable, seasonId: string): Promise<Read | null> {
  const found = await q.query(GOAL, [seasonId]);
  return found.rows[0] === undefined ? null : GoalRow.parse(found.rows[0]);
}

/** THE current season's id on the group's clock. */
async function seasonIn(q: Queryable, groupId: string, at: Date): Promise<string> {
  const today = await groupTodayOf(q, groupId, at);
  if (today === null) throw new GoalRefusal('no_group');
  return (await seasonsOf(q, groupId, today)).current.id;
}

async function goalLine(tx: Queryable, type: 'goal_set' | 'goal_reached', groupId: string, title: string, at: Date): Promise<void> {
  await tx.query('INSERT INTO chat_events (id, group_id, type, data, created_at) VALUES ($1, $2, $3, $4, $5)', [
    randomUUID(),
    groupId,
    type,
    JSON.stringify({ title }),
    at,
  ]);
}

/** Under the group's lines: the first time the total reaches the goal's figure, it is marked and told. */
async function tellIfReached(tx: Queryable, groupId: string, seasonId: string, at: Date): Promise<void> {
  const goal = await readGoal(tx, seasonId);
  if (goal === null || goal.reached || goal.target === null || goal.total < goal.target) return;
  await tx.query('UPDATE group_goals SET reached_at = $2 WHERE season_id = $1', [seasonId, at]);
  await goalLine(tx, 'goal_reached', groupId, goal.title, at);
}

/** The owner's hold on the group for a change, and its season: refused when they own it no longer. */
async function holdAsOwner(tx: Queryable, { groupId, personId, at }: GoalAsker): Promise<string> {
  await holdGroup(tx, groupId);
  const reason = await ownerRefusal(tx, groupId, personId);
  if (reason !== null) throw new GoalRefusal(reason);
  await lockLines(tx, groupId);
  return seasonIn(tx, groupId, at);
}

function set(db: Db, asker: GoalAsker, goal: NewGoal): Promise<void> {
  return db.transaction(async (tx) => {
    const { groupId, at } = asker;
    const seasonId = await holdAsOwner(tx, asker);
    const before = await readGoal(tx, seasonId);
    if (before !== null && before.currency !== goal.currency) await tx.query('DELETE FROM goal_shares WHERE season_id = $1', [seasonId]);
    await tx.query(
      `INSERT INTO group_goals AS g (season_id, group_id, title, currency, target, set_at) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (season_id) DO UPDATE
          SET title = EXCLUDED.title, currency = EXCLUDED.currency, target = EXCLUDED.target, set_at = EXCLUDED.set_at,
              reached_at = CASE WHEN g.target IS DISTINCT FROM EXCLUDED.target OR g.currency <> EXCLUDED.currency
                                THEN NULL ELSE g.reached_at END`,
      [seasonId, groupId, goal.title, goal.currency, goal.target, at],
    );
    if (before?.title !== goal.title) await goalLine(tx, 'goal_set', groupId, goal.title, at);
    await tellIfReached(tx, groupId, seasonId, at);
  });
}

function remove(db: Db, asker: GoalAsker): Promise<void> {
  return db.transaction(async (tx) => {
    const seasonId = await holdAsOwner(tx, asker);
    await tx.query('DELETE FROM group_goals WHERE season_id = $1', [seasonId]);
  });
}

/** Whether the figure was kept: a start writes it; without one, only over the one that is on. */
async function kept(tx: Queryable, memberId: string, seasonId: string, sent: SentShare, at: Date): Promise<boolean> {
  const written =
    sent.start === true
      ? await tx.query(
          `INSERT INTO goal_shares (member_id, season_id, amount, updated_at) VALUES ($1, $2, $3, $4)
           ON CONFLICT (member_id) DO UPDATE SET season_id = EXCLUDED.season_id, amount = EXCLUDED.amount, updated_at = EXCLUDED.updated_at
           RETURNING member_id`,
          [memberId, seasonId, sent.amount, at],
        )
      : await tx.query('UPDATE goal_shares SET amount = $3, updated_at = $4 WHERE member_id = $1 AND season_id = $2 RETURNING member_id', [
          memberId,
          seasonId,
          sent.amount,
          at,
        ]);
  return written.rows.length > 0;
}

function share(db: Db, { groupId, memberId, at }: Sharer, sent: SentShare): Promise<void> {
  return db.transaction(async (tx) => {
    await tx.query('SELECT 1 FROM groups WHERE id = $1 FOR KEY SHARE', [groupId]);
    await lockLines(tx, groupId);
    await lockCurrent(tx, memberId);
    const seasonId = await seasonIn(tx, groupId, at);
    const goal = await readGoal(tx, seasonId);
    if (goal === null) throw new GoalRefusal('no_goal');
    if (goal.currency !== sent.currency) throw new GoalRefusal('currency_differs');
    if (!(await kept(tx, memberId, seasonId, sent, at))) throw new GoalRefusal('not_sharing');
    await tellIfReached(tx, groupId, seasonId, at);
  });
}

/** A goal goes once a later season of its group has begun on the group's clock, or GOAL_KEPT_DAYS after
 * its own season's last day (or after the goal or a figure of it last moved, when that is later: a
 * group between seasons can still use it). Its figures go with it. */
const EXPIRED = `
  DELETE FROM group_goals goal USING seasons s, groups g
   WHERE s.id = goal.season_id AND g.id = goal.group_id
     AND (EXISTS (SELECT 1 FROM seasons later
                   WHERE later.group_id = s.group_id AND later.starts_on > s.ends_on
                     AND later.starts_on <= ($1::timestamptz AT TIME ZONE g.time_zone)::date)
          OR GREATEST(s.ends_on, (goal.set_at AT TIME ZONE g.time_zone)::date,
                      (SELECT max((f.updated_at AT TIME ZONE g.time_zone)::date) FROM goal_shares f WHERE f.season_id = goal.season_id))
             + $2::int < ($1::timestamptz AT TIME ZONE g.time_zone)::date)
  RETURNING goal.season_id`;

export function createGoalStore(db: Db): GoalStore {
  return Object.freeze({
    goalOf: async (seasonId: string): Promise<Goal | null> => {
      const goal = await readGoal(db, seasonId);
      if (goal === null) return null;
      return { title: goal.title, currency: goal.currency, target: goal.target, total: goal.total, adding: goal.adding };
    },
    set: (asker: GoalAsker, goal: NewGoal) => set(db, asker, goal),
    remove: (asker: GoalAsker) => remove(db, asker),
    share: (sharer: Sharer, sent: SentShare) => share(db, sharer, sent),
    stopSharing: (memberId: string): Promise<void> =>
      db.transaction(async (tx) => {
        await tx.query('SELECT 1 FROM members WHERE id = $1 FOR UPDATE', [memberId]);
        await tx.query('DELETE FROM goal_shares WHERE member_id = $1', [memberId]);
      }),
    sharesIn: async (memberId: string, seasonId: string): Promise<boolean> =>
      (await db.query('SELECT 1 FROM goal_shares WHERE member_id = $1 AND season_id = $2', [memberId, seasonId])).rows.length > 0,
    expire: async (at: Date): Promise<number> => (await db.query(EXPIRED, [at, GOAL_KEPT_DAYS])).rows.length,
  });
}
