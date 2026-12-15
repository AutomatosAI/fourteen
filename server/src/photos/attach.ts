// Attaching a photo, and taking it back, with the lines that show it (docs/api.md, "Photos"). Each
// is one transaction in the lock order of groups/current-member.ts: the group's lines, then the
// member's row, so a leave and an attach never cross (a leave deletes the member's photos).
//
// - chat: a `photo` event line of its own; taking the photo back takes the line back (a new seq, so
//   a poll lists it in `gone`).
// - check_in: the picture on the member's check-in for a day, shown in that check-in's line; one a
//   check-in (a second replaces the first); it goes with the check-in (the foreign key).
// - coach and message: no line of the server's (Chef's thread is on the phone; a room message is
//   Automatos's).
// Deleting a photo's row deletes its picture (the trigger on photos).

import { randomUUID } from 'node:crypto';

import { lockCurrent } from '../groups/current-member.js';
import { lockLines, NEXT_SEQ } from '../chat/events-store.js';
import type { Db, Queryable } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import { PHOTO_COLUMNS, photoById, photoOf, refOf, type Photo, type PhotoRef } from './rows.js';

export type InGroup = Readonly<{ personId: PersonId; groupId: string; memberId: string; at: Date }>;

export type ChatAttach = InGroup &
  Readonly<{ photoId: string; alt: string | null; caption: string | null }>;
export type CheckInAttach = InGroup &
  Readonly<{ photoId: string; alt: string | null; day: string }>;

export type Attached<T> =
  | Readonly<{ kind: 'attached' | 'again'; value: T }>
  | Readonly<{ kind: 'not_found' | 'no_check_in' }>;

async function lockedPhoto(
  tx: Queryable,
  photoId: string,
  personId: PersonId,
): Promise<Photo | null> {
  const photo = await photoById(tx, photoId);
  if (photo === null || photo.personId !== personId) return null;
  const locked = await tx.query(`SELECT ${PHOTO_COLUMNS} FROM photos WHERE id = $1 FOR UPDATE`, [
    photoId,
  ]);
  return locked.rows[0] === undefined ? null : photoOf(locked.rows[0]);
}

async function lockedIn(tx: Queryable, ask: InGroup, photoId: string): Promise<Photo | null> {
  await lockLines(tx, ask.groupId);
  await lockCurrent(tx, ask.memberId);
  return lockedPhoto(tx, photoId, ask.personId);
}

/** The photo as a `photo` line in the group's chat: the line's id. Again for the same photo: the same line. */
export function attachToChat(db: Db, ask: ChatAttach): Promise<Attached<string>> {
  return db.transaction(async (tx) => {
    const photo = await lockedIn(tx, ask, ask.photoId);
    if (photo === null) return { kind: 'not_found' };
    if (photo.use === 'chat' && photo.groupId === ask.groupId && photo.lineId !== null)
      return { kind: 'again', value: photo.lineId };
    if (photo.use !== null) return { kind: 'not_found' };
    const lineId = randomUUID();
    const data = { photo: refOf({ ...photo, alt: ask.alt }), caption: ask.caption };
    await tx.query(
      `INSERT INTO chat_events (id, group_id, member_id, type, data, created_at) VALUES ($1, $2, $3, 'photo', $4, $5)`,
      [lineId, ask.groupId, ask.memberId, JSON.stringify(data), ask.at],
    );
    await tx.query(
      `UPDATE photos SET use = 'chat', attached_at = $2, group_id = $3, member_id = $4, line_id = $5, alt = $6 WHERE id = $1`,
      [photo.id, ask.at, ask.groupId, ask.memberId, lineId, ask.alt],
    );
    return { kind: 'attached', value: lineId };
  });
}

/** Puts the photo (or none) in the member's check-in line for the day, under a new seq. */
async function showOnCheckIn(
  tx: Queryable,
  memberId: string,
  day: string,
  photo: PhotoRef | null,
): Promise<void> {
  const set = photo === null ? "data - 'photo'" : "jsonb_set(data, '{photo}', $3::jsonb)";
  await tx.query(
    `UPDATE chat_events SET data = ${set}, seq = ${NEXT_SEQ}
      WHERE member_id = $1 AND day = $2 AND type = 'check_in' AND removed_at IS NULL`,
    photo === null ? [memberId, day] : [memberId, day, JSON.stringify(photo)],
  );
}

/** The photo on the member's check-in for the day, replacing one there before. */
export function attachToCheckIn(db: Db, ask: CheckInAttach): Promise<Attached<PhotoRef>> {
  return db.transaction(async (tx) => {
    const photo = await lockedIn(tx, ask, ask.photoId);
    const checkIn = await tx.query('SELECT 1 FROM check_ins WHERE member_id = $1 AND day = $2', [
      ask.memberId,
      ask.day,
    ]);
    if (checkIn.rows.length === 0) return { kind: 'no_check_in' };
    if (photo === null) return { kind: 'not_found' };
    const ref = refOf({ ...photo, alt: ask.alt });
    const same =
      photo.use === 'check_in' && photo.memberId === ask.memberId && photo.day === ask.day;
    if (!same && photo.use !== null) return { kind: 'not_found' };
    await tx.query(
      `DELETE FROM photos WHERE member_id = $1 AND day = $2 AND use = 'check_in' AND id <> $3`,
      [ask.memberId, ask.day, photo.id],
    );
    await tx.query(
      `UPDATE photos SET use = 'check_in', attached_at = coalesce(attached_at, $2), group_id = $3, member_id = $4, day = $5, alt = $6
        WHERE id = $1`,
      [photo.id, ask.at, ask.groupId, ask.memberId, ask.day, ask.alt],
    );
    await showOnCheckIn(tx, ask.memberId, ask.day, ref);
    return { kind: same ? 'again' : 'attached', value: ref };
  });
}

/** Takes the picture off the member's check-in for the day, if it has one. */
export function detachFromCheckIn(db: Db, ask: InGroup & Readonly<{ day: string }>): Promise<void> {
  return db.transaction(async (tx) => {
    await lockLines(tx, ask.groupId);
    await lockCurrent(tx, ask.memberId);
    await tx.query(`DELETE FROM photos WHERE member_id = $1 AND day = $2 AND use = 'check_in'`, [
      ask.memberId,
      ask.day,
    ]);
    await showOnCheckIn(tx, ask.memberId, ask.day, null);
  });
}

/** Chef's turn: the person's own upload, marked as sent to a coach; null when it is not theirs to send. */
export async function attachToCoach(
  db: Db,
  photoId: string,
  personId: PersonId,
  at: Date,
): Promise<Photo | null> {
  const photo = await photoById(db, photoId);
  if (
    photo === null ||
    photo.personId !== personId ||
    (photo.use !== null && photo.use !== 'coach')
  )
    return null;
  const updated = await db.query(
    `UPDATE photos SET use = 'coach', attached_at = coalesce(attached_at, $3)
      WHERE id = $1 AND person_id = $2 AND (use IS NULL OR use = 'coach') RETURNING ${PHOTO_COLUMNS}`,
    [photoId, personId, at],
  );
  return updated.rows[0] === undefined ? null : photoOf(updated.rows[0]);
}

/** Lets go of a mark made for a turn that did not reach Chef, so the upload can be used again. */
export async function unmarkCoach(db: Db, photoId: string): Promise<void> {
  await db.query(
    `UPDATE photos SET use = NULL, attached_at = NULL WHERE id = $1 AND use = 'coach'`,
    [photoId],
  );
}

/** A post to the room with a coach mentioned: claims the upload for it before the post, once. */
export function claimForMessage(
  db: Db,
  ask: InGroup & Readonly<{ photoId: string; alt: string | null }>,
): Promise<Photo | null> {
  return db.transaction(async (tx) => {
    const photo = await lockedIn(tx, ask, ask.photoId);
    if (photo === null || photo.use !== null) return null;
    const updated = await tx.query(
      `UPDATE photos SET use = 'message', attached_at = $2, group_id = $3, member_id = $4, alt = $5 WHERE id = $1
       RETURNING ${PHOTO_COLUMNS}`,
      [photo.id, ask.at, ask.groupId, ask.memberId, ask.alt],
    );
    return updated.rows[0] === undefined ? null : photoOf(updated.rows[0]);
  });
}

/** After the post: the room message the picture went with; or, when nothing was saved, the claim let go. */
export async function settleMessage(
  db: Db,
  photoId: string,
  messageId: string | null,
): Promise<void> {
  if (messageId === null) {
    await db.query(
      `UPDATE photos SET use = NULL, attached_at = NULL, group_id = NULL, member_id = NULL, alt = NULL
        WHERE id = $1 AND use = 'message' AND message_id IS NULL`,
      [photoId],
    );
    return;
  }
  await db.query(`UPDATE photos SET message_id = $2 WHERE id = $1 AND use = 'message'`, [
    photoId,
    messageId,
  ]);
}

const RETAKES = 3;

/** The photo's row, locked; null when it is gone. */
async function rowLocked(tx: Queryable, photoId: string): Promise<Photo | null> {
  const locked = await tx.query(`SELECT ${PHOTO_COLUMNS} FROM photos WHERE id = $1 FOR UPDATE`, [
    photoId,
  ]);
  return locked.rows[0] === undefined ? null : photoOf(locked.rows[0]);
}

/** Takes back what shows the photo (its chat line, or its place on a check-in), then deletes it. */
async function deleteShown(tx: Queryable, photo: Photo, at: Date): Promise<void> {
  if (photo.use === 'chat' && photo.lineId !== null) {
    await tx.query(
      `UPDATE chat_events SET removed_at = $2, seq = ${NEXT_SEQ} WHERE id = $1 AND removed_at IS NULL`,
      [photo.lineId, at],
    );
  }
  if (photo.use === 'check_in' && photo.memberId !== null && photo.day !== null) {
    await showOnCheckIn(tx, photo.memberId, photo.day, null);
  }
  await tx.query('DELETE FROM photos WHERE id = $1', [photo.id]);
}

type Taken = Readonly<{ kind: 'done'; photo: Photo | null }> | Readonly<{ kind: 'moved' }>;

/**
 * One try, in the attach's lock order: the group's lines (as the photo was read), then the photo's
 * row, read again under them. A photo attached to a group between the two reads is `moved`: the
 * try ends with nothing done and the next locks that group's lines first.
 */
function takeBackOnce(db: Db, photoId: string, at: Date): Promise<Taken> {
  return db.transaction(async (tx) => {
    const seen = await photoById(tx, photoId);
    if (seen === null) return { kind: 'done', photo: null };
    if (seen.groupId !== null) await lockLines(tx, seen.groupId);
    const photo = await rowLocked(tx, photoId);
    if (photo === null) return { kind: 'done', photo: null };
    if (photo.groupId !== null && photo.groupId !== seen.groupId) return { kind: 'moved' };
    await deleteShown(tx, photo, at);
    return { kind: 'done', photo };
  });
}

/** Deletes a photo and takes back what shows it; the photo as it was, or null when it was gone. */
export async function takeBack(db: Db, photoId: string, at: Date): Promise<Photo | null> {
  for (let tries = 0; tries < RETAKES; tries += 1) {
    const taken = await takeBackOnce(db, photoId, at);
    if (taken.kind === 'done') return taken.photo;
  }
  throw new Error('A photo kept moving while it was taken back.');
}
