// The rooms' reads and writes (docs/api.md, "Train together"). What each one means is room.ts's; this
// file makes it true when several people, or several servers, do it at once. Each write is one
// transaction that reads the room again under its lock, and the last thing it does is tell every
// server's streams that the room changed (the room's id and nothing else: live/channel.ts).
//
// The locks, always in this order, which is leaving's (groups/current-member.ts) with a room after it:
// 1. the group's row, shared with other rooms' writes, and never held beside a leave of the group
//    (groups/leaving.ts takes it whole): from here on no membership of the group ends;
// 2. the group's lines (chat/events-store.ts), when the write can end the room: the end writes a line;
// 3. the person's row, to open or to join: it is what makes "one room at a time" hold across their
//    groups, since a person's second request waits here and then finds the first one's room;
// 4. the room's row.
// A move or a pause takes the last alone. A row a leave deleted a moment before is then not there to change.
//
// The end of a room is one update of a room not yet over, under those locks, with the chat's line in the
// same transaction: so there is one line, whoever ends it, the last to finish or the job.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import type { Workout } from '../book/content.js';
import type { Writer } from '../book/store.js';
import { lockLines } from '../chat/events-store.js';
import { TOGETHER_FEWEST, type TogetherData } from '../chat/shared-data.js';
import { lockCurrent, MembershipEnded } from '../groups/current-member.js';
import { ROOMS_CHANNEL } from '../live/channel.js';
import type { Db, Queryable } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import { lockPerson } from '../people/lock.js';
import type { CheckInType } from '../scoring/person.js';
import {
  beginsOf,
  byOf,
  endedOf,
  hasTitle,
  isLast,
  isOpenTo,
  joinsAtOf,
  lineNamesOf,
  personIn,
  progressed,
  startOf,
  takesMore,
  type Room,
  type RoomPerson,
  type RoomViewer,
} from './room.js';
import { lockedRoom, roomsWhere, workoutOfRoom } from './rows.js';
import { COUNTDOWN_MS, OVER_SHOWN_MS, ROOM_KEPT_MS, ROOM_MS, WAITING_MS, type Progress } from './schemas.js';

/** Whose workout it is, and their membership in the room's group. */
export type WordsBy = Readonly<{ personId: PersonId; memberId: string }>;

/** The workout a room is opened with, as the server read it (workout.ts); `wordsBy` null for one of the library's. */
export type RoomWorkout = Readonly<{ content: Workout; writer: Writer | null; checkIn: CheckInType | null; wordsBy: WordsBy | null }>;

/** Someone acting on a room: which one, in which group, and who they are in it. */
export type RoomAct = Readonly<{ roomId: string; groupId: string; viewer: RoomViewer; at: Date }>;
type Opening = Readonly<{ personId: PersonId; memberId: string; groupId: string; workout: RoomWorkout; at: Date }>;

export type Opened = Readonly<{ kind: 'opened'; roomId: string }> | Readonly<{ kind: 'already_open' }>;
export type Joined = 'joined' | 'not_found' | 'too_late' | 'already_open';
export type Started = 'started' | 'not_found' | 'not_yours';
export type Moved = 'taken' | 'not_found' | 'past_the_end';

export interface TogetherStore {
  /** Opens a room with the person in it. Throws MembershipEnded when they have left the group. */
  open(opening: Opening): Promise<Opened>;
  join(act: RoomAct & Readonly<{ personId: PersonId }>): Promise<Joined>;
  start(act: RoomAct): Promise<Started>;
  progress(act: RoomAct & Readonly<{ progress: Progress }>): Promise<Moved>;
  leave(act: RoomAct): Promise<'left' | 'not_found'>;
  roomOf(id: string): Promise<Room | null>;
  workoutOf(id: string): Promise<Workout | null>;
  /** The group's rooms that anyone could still be shown at `at`, over ones of the last hour among them. */
  roomsIn(groupId: string, at: Date): Promise<Room[]>;
  /** Whether the person is in a room that is not over and is not done with it, in any of their groups. */
  isBusy(personId: PersonId, at: Date): Promise<boolean>;
  /** The memberships in the group of those of these people who are current members and are not deleting everything. */
  membersAmong(groupId: string, personIds: readonly string[]): Promise<readonly Readonly<{ personId: string; memberId: string }>[]>;
  /** Ends every room the clock (or everyone's going) has ended and no write has: the count. */
  endDue(at: Date): Promise<number>;
  /** Deletes the rooms over for ROOM_KEPT_MS: the count. */
  forget(at: Date): Promise<number>;
}

const before = (at: Date, ms: number): Date => new Date(at.getTime() - ms);

/** The group's row, shared: until the transaction ends, nobody's membership of it does. */
async function holdGroup(tx: Queryable, groupId: string): Promise<void> {
  const found = await tx.query('SELECT 1 FROM groups WHERE id = $1 FOR KEY SHARE', [groupId]);
  if (found.rows.length === 0) throw new MembershipEnded();
}

const tell = async (tx: Queryable, roomId: string): Promise<void> => {
  await tx.query('SELECT pg_notify($1, $2)', [ROOMS_CHANNEL, roomId]);
};

/** Whether the person is busy in a room at $2: in it and not done with it (room.ts isBusyIn), and it neither closed unstarted nor past its longest (endedOf). */
async function isBusy(q: Queryable, personId: PersonId, at: Date): Promise<boolean> {
  const found = await q.query(
    `SELECT 1 FROM together_people t JOIN members m ON m.id = t.member_id JOIN together_rooms r ON r.id = t.room_id
      WHERE m.person_id = $1 AND m.left_at IS NULL AND t.finished_at IS NULL
        AND ((r.state = 'waiting' AND r.opened_at > $2) OR (r.state = 'going' AND r.starts_at > $3)) LIMIT 1`,
    [personId, before(at, WAITING_MS), before(at, ROOM_MS)],
  );
  return found.rows.length > 0;
}

async function putIn(tx: Queryable, roomId: string, memberId: string, joinedAt: Date, beganAt: Date | null): Promise<void> {
  await tx.query('INSERT INTO together_people (room_id, member_id, joined_at, began_at) VALUES ($1, $2, $3, $4)', [roomId, memberId, joinedAt, beganAt]);
}

async function openIn(tx: Queryable, { personId, memberId, groupId, workout, at }: Opening): Promise<Opened> {
  await holdGroup(tx, groupId);
  await lockPerson(tx, personId);
  await lockCurrent(tx, memberId);
  if (await isBusy(tx, personId, at)) return { kind: 'already_open' };
  const roomId = randomUUID();
  const { content, writer, checkIn, wordsBy } = workout;
  await tx.query(
    `INSERT INTO together_rooms (id, group_id, opened_by, content, written_by, check_in, opened_at, library, words_by)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, (SELECT id FROM members WHERE id = $9))`,
    [roomId, groupId, memberId, JSON.stringify(content), writer, checkIn, at, wordsBy === null, wordsBy?.memberId ?? null],
  );
  await putIn(tx, roomId, memberId, at, null);
  return { kind: 'opened', roomId };
}

/** The room under its lock, when it is one of the group's and open to whoever acts; else null. */
async function openRoom(tx: Queryable, { roomId, groupId, viewer, at }: RoomAct): Promise<Room | null> {
  const room = await lockedRoom(tx, roomId);
  return room !== null && room.groupId === groupId && isOpenTo(room, viewer, at) ? room : null;
}

async function joinIn(tx: Queryable, act: RoomAct & Readonly<{ personId: PersonId }>): Promise<Joined> {
  await holdGroup(tx, act.groupId);
  await lockPerson(tx, act.personId);
  await lockCurrent(tx, act.viewer.memberId);
  const room = await openRoom(tx, act);
  if (room === null) return 'not_found';
  if (personIn(room, act.viewer.memberId) !== null) return 'joined';
  if (!takesMore(room, act.at)) return 'too_late';
  if (await isBusy(tx, act.personId, act.at)) return 'already_open';
  await putIn(tx, room.id, act.viewer.memberId, joinsAtOf(room, act.at), beginsOf(room, act.at));
  await tell(tx, room.id);
  return 'joined';
}

async function startIn(tx: Queryable, act: RoomAct): Promise<Started> {
  const room = await openRoom(tx, act);
  if (room === null) return 'not_found';
  if (byOf(room)?.memberId !== act.viewer.memberId) return 'not_yours';
  if (room.startsAt !== null) return 'started';
  const startsAt = startOf(act.at);
  await tx.query(`UPDATE together_rooms SET state = 'going', starts_at = $2 WHERE id = $1`, [room.id, startsAt]);
  await tx.query('UPDATE together_people SET began_at = $2 WHERE room_id = $1', [room.id, startsAt]);
  await tell(tx, room.id);
  return 'started';
}

/** Puts the room down as over, with the chat's line when two or more finished; the caller holds the group's lines and the room. */
async function endIn(tx: Queryable, room: Room, endedAt: Date, at: Date): Promise<void> {
  await tx.query(`UPDATE together_rooms SET state = 'over', ended_at = $2 WHERE id = $1`, [room.id, endedAt]);
  const people = lineNamesOf(room);
  if (people.length >= TOGETHER_FEWEST && hasTitle(room)) {
    const data: TogetherData = { title: room.title, people, ...(room.wordsBy === null ? {} : { wordsBy: room.wordsBy }) };
    await tx.query(`INSERT INTO chat_events (id, group_id, type, data, created_at) VALUES ($1, $2, 'together', $3, $4)`, [
      randomUUID(),
      room.groupId,
      JSON.stringify(data),
      at,
    ]);
  }
  await tell(tx, room.id);
}

/** After a change to who is in the room or has finished: ended when that ended it, else told. */
async function settleIn(tx: Queryable, room: Room, at: Date): Promise<void> {
  if (endedOf(room, at) === null) await tell(tx, room.id);
  else await endIn(tx, room, at, at);
}

async function writePerson(tx: Queryable, roomId: string, person: RoomPerson): Promise<void> {
  await tx.query(
    `UPDATE together_people SET state = $3, step = $4, paused_at = $5, paused_ms = $6, finished_at = $7 WHERE room_id = $1 AND member_id = $2`,
    [roomId, person.memberId, person.state, person.step, person.pausedAt, person.pausedMs, person.finishedAt],
  );
}

async function progressIn(tx: Queryable, act: RoomAct & Readonly<{ progress: Progress }>): Promise<Moved> {
  const { progress, viewer, at } = act;
  if (isLast(progress.state)) {
    await holdGroup(tx, act.groupId);
    await lockLines(tx, act.groupId);
  }
  const room = await openRoom(tx, act);
  const person = room === null ? null : personIn(room, viewer.memberId);
  if (room === null || person === null) return 'not_found';
  if (progress.step > room.steps) return 'past_the_end';
  const next = progressed(room, person, progress, at);
  if (next === person) return 'taken';
  await writePerson(tx, room.id, next);
  await settleIn(tx, { ...room, people: room.people.map((one) => (one === person ? next : one)) }, at);
  return 'taken';
}

async function leaveIn(tx: Queryable, act: RoomAct): Promise<'left' | 'not_found'> {
  await holdGroup(tx, act.groupId);
  await lockLines(tx, act.groupId);
  const room = await openRoom(tx, act);
  if (room === null) return 'not_found';
  if (personIn(room, act.viewer.memberId) === null) return 'left';
  await tx.query('DELETE FROM together_people WHERE room_id = $1 AND member_id = $2', [room.id, act.viewer.memberId]);
  await settleIn(tx, { ...room, people: room.people.filter((one) => one.memberId !== act.viewer.memberId) }, act.at);
  return 'left';
}

async function endIfDue(tx: Queryable, { id, groupId }: Room, at: Date): Promise<boolean> {
  await holdGroup(tx, groupId);
  await lockLines(tx, groupId);
  const room = await lockedRoom(tx, id);
  const endedAt = room === null || room.endedAt !== null ? null : endedOf(room, at);
  if (room === null || endedAt === null) return false;
  await endIn(tx, room, endedAt, at);
  return true;
}

/** Every room due, each in its own transaction: one that fails is tried again next time and never stops the rest. */
async function endDue(db: Db, at: Date): Promise<number> {
  const due = (await roomsWhere(db, `r.state <> 'over'`, [])).filter((room) => endedOf(room, at) !== null);
  const failures: unknown[] = [];
  const ended: boolean[] = [];
  for (const room of due) {
    try {
      ended.push(await db.transaction((tx) => endIfDue(tx, room, at)));
    } catch (error) {
      if (!(error instanceof MembershipEnded)) failures.push(error); // the group went, and its rooms with it
    }
  }
  if (failures.length > 0) throw failures[0];
  return ended.filter(Boolean).length;
}

/** `gone` for a write whose membership or group ended while it was in flight. */
async function orGone<T>(write: Promise<T>, gone: T): Promise<T> {
  try {
    return await write;
  } catch (error) {
    if (error instanceof MembershipEnded) return gone;
    throw error;
  }
}

const AmongRow = z.object({ person_id: z.string(), id: z.string() });

export function createTogetherStore(db: Db): TogetherStore {
  return Object.freeze({
    open: (opening: Opening) => db.transaction((tx) => openIn(tx, opening)),
    join: (act: RoomAct & Readonly<{ personId: PersonId }>) => orGone<Joined>(db.transaction((tx) => joinIn(tx, act)), 'not_found'),
    start: (act: RoomAct) => db.transaction((tx) => startIn(tx, act)),
    progress: (act: RoomAct & Readonly<{ progress: Progress }>) => orGone<Moved>(db.transaction((tx) => progressIn(tx, act)), 'not_found'),
    leave: (act: RoomAct) => orGone<'left' | 'not_found'>(db.transaction((tx) => leaveIn(tx, act)), 'not_found'),
    roomOf: async (id: string): Promise<Room | null> => (await roomsWhere(db, 'r.id = $1', [id]))[0] ?? null,
    workoutOf: (id: string) => workoutOfRoom(db, id),
    roomsIn: (groupId: string, at: Date) =>
      roomsWhere(db, 'r.group_id = $1 AND r.opened_at > $2', [groupId, before(at, WAITING_MS + COUNTDOWN_MS + ROOM_MS + OVER_SHOWN_MS)]),
    isBusy: (personId: PersonId, at: Date) => isBusy(db, personId, at),
    membersAmong: async (groupId: string, personIds: readonly string[]) => {
      const found = await db.query(
        `SELECT m.person_id, m.id FROM members m JOIN people p ON p.id = m.person_id
          WHERE m.group_id = $1 AND m.person_id = ANY($2::text[]) AND m.left_at IS NULL AND p.erasing_at IS NULL`,
        [groupId, [...personIds]],
      );
      return found.rows.map((row) => AmongRow.parse(row)).map((row) => ({ personId: row.person_id, memberId: row.id }));
    },
    endDue: (at: Date) => endDue(db, at),
    forget: async (at: Date): Promise<number> => {
      const gone = await db.query(`DELETE FROM together_rooms WHERE state = 'over' AND ended_at <= $1 RETURNING id`, [before(at, ROOM_KEPT_MS)]);
      return gone.rows.length;
    },
  });
}
