// The writes that go to every group of a person's that takes them (docs/api.md, "More than one
// group"): a check-in and its taking back, a dry answer and targets. The route works out, for each
// group on its own clock and season, whether it takes the write; this writes to those in one
// transaction (groups/current-member.ts inEveryGroup: each group's lines, then its member's row, in
// group id order), with everything the write makes in that group: the check-in's line (with its
// picture, if the day's check-in had one), or the line taken back. A membership that ended before
// the write reached it is passed over; when every one has, MembershipEnded (404 no_group).
//
// Each row stays on its membership, one in each group, so leaving one group takes that group's copy
// and no other.

import { checkInLineIn, removeCheckInLineIn } from '../chat/events-store.js';
import { CURRENT_MEMBER, inEveryGroup, type GroupTarget } from '../groups/current-member.js';
import type { Db, Queryable } from '../people/db.js';
import { checkInPhotoOf } from '../photos/rows.js';
import type { Answer, CheckIn, Targets } from '../scoring/index.js';
import { CHECK_IN_COLUMNS, checkInParams, CheckInRow, checkInOf, UPSERT_CHECK_IN, UpsertedRow, type CheckInOutcome } from './check-in-rows.js';

/** A group that takes the write, and its day on its own clock. */
export type DayTarget = GroupTarget & Readonly<{ date: string }>;

export type CheckInWritten = Readonly<{ outcome: CheckInOutcome; checkIn: CheckIn; lineId: string | null }>;

/** A session as the app sends it: its day is each group's own. */
export type Session = Omit<CheckIn, 'date'>;

/** The check-in row in one group: inserted, replaced (health over manual) or kept as it was. */
async function sessionIn(tx: Queryable, target: DayTarget, session: Session, at: Date): Promise<Omit<CheckInWritten, 'lineId'>> {
  const [written] = (await tx.query(UPSERT_CHECK_IN, checkInParams(target.memberId, { ...session, date: target.date }, at))).rows;
  if (written !== undefined) {
    const parsed = UpsertedRow.parse(written);
    return { outcome: parsed.inserted ? 'created' : 'replaced', checkIn: checkInOf(parsed) };
  }
  const kept = await tx.query(`SELECT ${CHECK_IN_COLUMNS} FROM check_ins WHERE member_id = $1 AND day = $2`, [target.memberId, target.date]);
  return { outcome: 'kept', checkIn: checkInOf(CheckInRow.parse(kept.rows[0])) };
}

/** The check-in and its line in one group, written for every outcome so a retry puts the line right. */
async function checkInIn(tx: Queryable, target: DayTarget, session: Session, at: Date): Promise<CheckInWritten> {
  const { outcome, checkIn } = await sessionIn(tx, target, session, at);
  const photo = await checkInPhotoOf(tx, target.memberId, target.date);
  const line = {
    type: checkIn.type,
    minutes: checkIn.minutes,
    source: checkIn.source,
    ...(photo === null ? {} : { photo }),
    // for the coaches' words alone (chat/audience.ts): the app's view of the line has neither (chat/items.ts)
    ...(checkIn.origin === undefined ? {} : { healthConnect: true as const }),
    ...(checkIn.typed === undefined ? {} : { typed: checkIn.typed.type }),
  };
  const lineId = await checkInLineIn(tx, target.groupId, target.memberId, target.date, line, at);
  return { outcome, checkIn, lineId };
}

/** The session in each group that takes it; null for one passed over. */
export function checkInEvery(db: Db, targets: readonly DayTarget[], session: Session, at: Date): Promise<(CheckInWritten | null)[]> {
  return inEveryGroup(db, targets, (tx, target) => checkInIn(tx, target, session, at));
}

/** A check-in to take back, and the session it must be (null: whichever the day holds). */
export type TakeBack = DayTarget & Readonly<{ startedAt: Date | null }>;

/** Takes the day's check-in back in each group, its line (and so its picture's) with it. */
export async function deleteCheckInEvery(db: Db, targets: readonly TakeBack[], at: Date): Promise<void> {
  await inEveryGroup(db, targets, async (tx, target) => {
    const taken = await tx.query(
      'DELETE FROM check_ins WHERE member_id = $1 AND day = $2 AND ($3::timestamptz IS NULL OR started_at = $3::timestamptz) RETURNING day',
      [target.memberId, target.date, target.startedAt],
    );
    if (taken.rows.length > 0 || target.startedAt === null) await removeCheckInLineIn(tx, target.memberId, target.date, at);
    return true;
  });
}

/** The dry answer in each group that takes it. */
export async function answerDryEvery(db: Db, targets: readonly DayTarget[], answer: Answer, at: Date): Promise<void> {
  await inEveryGroup(db, targets, async (tx, target) => {
    await tx.query(
      `${CURRENT_MEMBER}
       INSERT INTO dry_days (member_id, day, answer, answered_at)
       SELECT current.id, $2::date, $3::text, $4::timestamptz FROM current
       ON CONFLICT (member_id, day) DO UPDATE SET answer = EXCLUDED.answer, answered_at = EXCLUDED.answered_at`,
      [target.memberId, target.date, answer, at],
    );
    return true;
  });
}

/** A group's Monday of this week, on its own clock. */
export type MondayTarget = GroupTarget & Readonly<{ fromMonday: string }>;

/** The targets in every group, each from the Monday of this week on that group's clock. */
export async function setTargetsEvery(db: Db, targets: readonly MondayTarget[], set: Targets, at: Date): Promise<void> {
  await inEveryGroup(db, targets, async (tx, target) => {
    await tx.query(
      `${CURRENT_MEMBER}
       INSERT INTO member_targets (member_id, from_monday, sessions_a_week, dry, set_at)
       SELECT current.id, $2::date, $3::int, $4::boolean, $5::timestamptz FROM current
       ON CONFLICT (member_id, from_monday)
       DO UPDATE SET sessions_a_week = EXCLUDED.sessions_a_week, dry = EXCLUDED.dry, set_at = EXCLUDED.set_at`,
      [target.memberId, target.fromMonday, set.sessionsAWeek, set.dry, at],
    );
    return true;
  });
}
