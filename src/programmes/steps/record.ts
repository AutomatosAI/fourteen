// Where the person is in their programmes (PRD-004 US-412), kept in the encrypted store on this phone
// only: no request, query key, cache entry or log line carries a step or a hit (src/lifted/__tests__/
// lifted-privacy.test.ts, src/api/__tests__/request-bodies.test.ts). A session starts at step 0. One
// hit (finished in the player with no move skipped and not ended early: src/workouts/results.ts)
// moves it up a step, at most once a week (Monday to Sunday, by the day the workout began), up to
// the programme's weeks less one; one not hit stays, and the person can step it back by hand. The
// next session is the one after the last finished, round and round. The programme followed is the
// one kept or started last, else the newest there is. A new phone starts every session at its first
// step: nothing of this is anywhere else. Leaving empties it (src/session/leave.ts). Pure.

import { z } from 'zod';

import { mondayOf } from '../../lib/calendar';
import { CheckInTypeSchema, DaySchema, type CheckInType } from '../../today/schemas';
import { SESSIONS_MOST, WEEKS_MOST, type Programme } from '../content';
import { stepWithin, topStep } from './step-up';

export const STEPS_STORAGE_KEY = 'fourteen.programme-steps';

/** More than a person can keep at once (5): the ones touched longest ago go first. */
export const RECORDS_MOST = 10;
const DAYS_A_WEEK = 7;
const MS_A_DAY = 24 * 60 * 60 * 1000;

const Moment = z.number().int().nonnegative();

const SessionRecordSchema = z.object({
  step: z
    .number()
    .int()
    .min(0)
    .max(WEEKS_MOST - 1),
  /** The Monday of the week it last moved up in; null until it has. */
  upIn: DaySchema.nullable(),
  /** When it was last finished; null until it has been. */
  doneAt: Moment.nullable(),
});
export type SessionRecord = z.infer<typeof SessionRecordSchema>;

const ProgrammeRecordSchema = z.object({
  /** The check-in its finish offers first, from what was asked for. */
  type: CheckInTypeSchema,
  /** Trainer's answer it came from, for "Report this"; null when not known on this phone. */
  replyId: z.string().min(1).max(200).nullable(),
  /** The day its first session was started; null until one is. */
  startedOn: DaySchema.nullable(),
  touchedAt: Moment,
  sessions: z.array(SessionRecordSchema).max(SESSIONS_MOST),
});
export type ProgrammeRecord = z.infer<typeof ProgrammeRecordSchema>;

export const StepsSchema = z.object({
  following: z.string().min(1).nullable(),
  programmes: z.record(z.string().min(1), ProgrammeRecordSchema),
});
export type Steps = z.infer<typeof StepsSchema>;

export const NO_STEPS: Steps = Object.freeze({ following: null, programmes: {} });

const FIRST_SESSION: SessionRecord = Object.freeze({ step: 0, upIn: null, doneAt: null });

/** What is kept of a programme; null for none, read as an own property only. */
export function recordOf(steps: Steps, id: string): ProgrammeRecord | null {
  return Object.hasOwn(steps.programmes, id) ? (steps.programmes[id] ?? null) : null;
}

export function sessionRecord(record: ProgrammeRecord | null, session: number): SessionRecord {
  return record?.sessions[session] ?? FIRST_SESSION;
}

/** The step a session is at, held to what the programme has. */
export function stepOf(
  record: ProgrammeRecord | null,
  programme: Pick<Programme, 'weeks'>,
  session: number,
): number {
  return stepWithin(programme, sessionRecord(record, session).step);
}

/** The record put in place, the one touched longest ago going past RECORDS_MOST. */
function withRecord(steps: Steps, id: string, record: ProgrammeRecord): Steps['programmes'] {
  const others = Object.entries(steps.programmes)
    .filter(([each]) => each !== id)
    .sort(([, a], [, b]) => b.touchedAt - a.touchedAt)
    .slice(0, RECORDS_MOST - 1);
  return Object.fromEntries([[id, record], ...others]);
}

function newRecord(now: number, known?: Readonly<{ type: CheckInType; replyId: string | null }>) {
  return {
    type: known?.type ?? ('strength' as const),
    replyId: known?.replyId ?? null,
    startedOn: null,
    touchedAt: now,
    sessions: [],
  };
}

/** A programme just kept is the one followed. One kept before stays where the person was in it. */
export function withKept(
  steps: Steps,
  id: string,
  kept: Readonly<{ type: CheckInType; replyId: string | null; now: number }>,
): Steps {
  const was = recordOf(steps, id);
  const record = was === null ? newRecord(kept.now, kept) : { ...was, touchedAt: kept.now };
  return { following: id, programmes: withRecord(steps, id, record) };
}

/** One of its sessions started in the player: it is the one followed, and its first week begins. */
export function withStarted(
  steps: Steps,
  id: string,
  at: Readonly<{ now: number; day: string }>,
): Steps {
  const was = recordOf(steps, id) ?? newRecord(at.now);
  const record = { ...was, startedOn: was.startedOn ?? at.day, touchedAt: at.now };
  return { following: id, programmes: withRecord(steps, id, record) };
}

function withSession(
  record: ProgrammeRecord,
  session: number,
  change: (was: SessionRecord) => SessionRecord,
): ProgrammeRecord {
  const length = Math.max(record.sessions.length, session + 1);
  const sessions = Array.from({ length }, (_, index) => {
    const was = sessionRecord(record, index);
    return index === session ? change(was) : was;
  });
  return { ...record, sessions };
}

/** A session finished in the player. */
export type Finished = Readonly<{
  id: string;
  session: number;
  weeks: number;
  hit: boolean;
  /** The day the workout began. */
  day: string;
  now: number;
}>;

function steppedUp(was: SessionRecord, finished: Finished): SessionRecord {
  const week = mondayOf(finished.day);
  const up = finished.hit && was.upIn !== week && was.step < topStep(finished);
  return up ? { ...was, step: was.step + 1, upIn: week } : was;
}

/** After a session ends: done now, and a step up for a hit. A programme deleted meanwhile: nothing. */
export function withFinished(steps: Steps, finished: Finished): Steps {
  const record = recordOf(steps, finished.id);
  if (record === null || finished.session >= SESSIONS_MOST) return steps;
  const next = withSession(record, finished.session, (was) => ({
    ...steppedUp(was, finished),
    doneAt: finished.now,
  }));
  return {
    ...steps,
    programmes: withRecord(steps, finished.id, { ...next, touchedAt: finished.now }),
  };
}

/** A session one step back, by hand; at its first step, or with none kept, as it was. */
export function withSteppedBack(
  steps: Steps,
  id: string,
  session: number,
  programme: Pick<Programme, 'weeks'>,
): Steps {
  const record = recordOf(steps, id);
  const step = stepOf(record, programme, session);
  if (record === null || step === 0) return steps;
  const next = withSession(record, session, (was) => ({ ...was, step: step - 1 }));
  return { ...steps, programmes: withRecord(steps, id, next) };
}

/** A programme deleted: nothing of it is kept, and it is followed no more. */
export function withoutProgramme(steps: Steps, id: string): Steps {
  const programmes = Object.fromEntries(
    Object.entries(steps.programmes).filter(([each]) => each !== id),
  );
  return { following: steps.following === id ? null : steps.following, programmes };
}

/** The programme followed: the one kept or started last, else the first there is (the newest). */
export function followedOf<T extends Readonly<{ id: string }>>(
  steps: Steps,
  items: readonly T[],
): T | null {
  return items.find((item) => item.id === steps.following) ?? items[0] ?? null;
}

/** Which of `count` sessions comes next: the one after the last finished, the first to begin with. */
export function nextIndex(record: ProgrammeRecord | null, count: number): number {
  const done = Array.from({ length: count }, (_, index) => sessionRecord(record, index).doneAt);
  const last = done.reduce<number>(
    (best, at, index) => (at !== null && at > (done[best] ?? -1) ? index : best),
    -1,
  );
  return (last + 1) % count;
}

/** The programme's week today: which one, from 1, and whether its weeks are over. */
export type ProgrammeWeek = Readonly<{ week: number; over: boolean }>;

/** Null until its first session is started. */
export function weekOfProgramme(
  record: ProgrammeRecord | null,
  programme: Pick<Programme, 'weeks'>,
  today: string,
): ProgrammeWeek | null {
  if (record === null || record.startedOn === null) return null;
  const from = Date.parse(mondayOf(record.startedOn));
  const days = Math.round((Date.parse(mondayOf(today)) - from) / MS_A_DAY);
  const week = Math.max(1, Math.floor(days / DAYS_A_WEEK) + 1);
  return { week: Math.min(week, programme.weeks), over: week > programme.weeks };
}
