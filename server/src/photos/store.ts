// The photos' records (migrations/1797379200000_fourteen-photos.sql): who uploaded each, its size,
// what it is attached to, and the uploads counted for the per-person limits. The bytes are behind
// the PhotoBlobs port (blobs.ts). Attaching a photo to a line, and taking it back, is attach.ts.
// Every row read is checked with zod; every statement is parameterised. No alt text is logged.

import { randomUUID } from 'node:crypto';

import { z } from 'zod';

import type { Db, Queryable } from '../people/db.js';
import type { PersonId } from '../people/ids.js';
import * as attach from './attach.js';
import type { PhotoBlobs } from './blobs.js';
import {
  checkInPhotoOf,
  PHOTO_COLUMNS,
  photoById,
  photoOf,
  type Photo,
  type PhotoRef,
} from './rows.js';

export { refOf, type Photo, type PhotoRef, type PhotoUse } from './rows.js';

export type NewPhoto = Readonly<{
  personId: PersonId;
  clientKey: string;
  width: number;
  height: number;
  bytes: Buffer;
  at: Date;
}>;

/** What keeping an upload came to: made, the same client key again, or over the day's limits. */
export type Uploaded =
  Readonly<{ kind: 'created' | 'again'; photo: Photo }> | Readonly<{ kind: 'over_limit' }>;

export type UploadsSince = Readonly<{ count: number; bytes: number }>;

/** A person's uploads, and their bytes, in any 24 hours. */
export const UPLOADS_A_DAY = 30;
export const UPLOAD_BYTES_A_DAY = 40 * 1024 * 1024;

/** A photo is kept this long, whatever it is attached to. */
export const PHOTO_KEPT_DAYS = 90;
/** An upload never attached to anything is deleted after this long. */
export const UNATTACHED_KEPT_MS = 24 * 3_600_000;
const DAY_MS = 86_400_000;

/** One upload of a person at a time: the limits are counted and the row written under it. */
const LOCK_UPLOADS =
  "SELECT pg_advisory_xact_lock(hashtextextended('fourteen.photo_uploads:' || $1::text, 0))";

async function byClientKey(
  db: Queryable,
  personId: PersonId,
  clientKey: string,
): Promise<Photo | null> {
  const found = await db.query(
    `SELECT ${PHOTO_COLUMNS} FROM photos WHERE person_id = $1 AND client_key = $2`,
    [personId, clientKey],
  );
  return found.rows[0] === undefined ? null : photoOf(found.rows[0]);
}

const overLimit = (used: UploadsSince, adding: number): boolean =>
  used.count >= UPLOADS_A_DAY || used.bytes + adding > UPLOAD_BYTES_A_DAY;

/**
 * Keeps an upload, under the person's lock: the same client key answers the photo it made; the
 * day's limits are counted with this upload's bytes; then the row, its bytes and its count.
 */
async function create(db: Db, blobs: PhotoBlobs, input: NewPhoto): Promise<Uploaded> {
  return db.transaction(async (tx) => {
    await tx.query(LOCK_UPLOADS, [input.personId]);
    const earlier = await byClientKey(tx, input.personId, input.clientKey);
    if (earlier !== null) return { kind: 'again', photo: earlier };
    const since = new Date(input.at.getTime() - DAY_MS);
    if (overLimit(await uploadsSince(tx, input.personId, since), input.bytes.length))
      return { kind: 'over_limit' };
    const inserted = await tx.query(
      `INSERT INTO photos (id, person_id, client_key, width, height, byte_count, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${PHOTO_COLUMNS}`,
      [
        randomUUID(),
        input.personId,
        input.clientKey,
        input.width,
        input.height,
        input.bytes.length,
        input.at,
      ],
    );
    const photo = photoOf(inserted.rows[0]);
    await blobs.put(photo.id, input.bytes, tx);
    await tx.query(
      'INSERT INTO photo_uploads (person_id, uploaded_at, byte_count) VALUES ($1, $2, $3)',
      [input.personId, input.at, input.bytes.length],
    );
    return { kind: 'created', photo };
  });
}

const CountRow = z.object({ count: z.number().int(), bytes: z.number().int() });

async function uploadsSince(db: Queryable, personId: PersonId, since: Date): Promise<UploadsSince> {
  const result = await db.query(
    `SELECT count(*)::int AS count, coalesce(sum(byte_count), 0)::int AS bytes FROM photo_uploads
      WHERE person_id = $1 AND uploaded_at > $2`,
    [personId, since],
  );
  return CountRow.parse(result.rows[0]);
}

const IdRow = z.object({ id: z.string() });

/** The photos past their time: every one 90 days old, and an upload never attached a day old. */
async function expiredOf(db: Db, at: Date): Promise<string[]> {
  const result = await db.query(
    `SELECT id::text AS id FROM photos
      WHERE created_at < $1 OR (attached_at IS NULL AND created_at < $2)
      ORDER BY created_at LIMIT 500`,
    [
      new Date(at.getTime() - PHOTO_KEPT_DAYS * DAY_MS),
      new Date(at.getTime() - UNATTACHED_KEPT_MS),
    ],
  );
  return result.rows.map((row) => IdRow.parse(row).id);
}

async function forByMessage(
  db: Db,
  groupId: string,
  messageIds: readonly string[],
): Promise<ReadonlyMap<string, Photo>> {
  if (messageIds.length === 0) return new Map();
  const result = await db.query(
    `SELECT ${PHOTO_COLUMNS} FROM photos WHERE group_id = $1 AND message_id = ANY($2::text[])`,
    [groupId, [...messageIds]],
  );
  const photos = result.rows.map(photoOf);
  return new Map(
    photos.flatMap((photo) =>
      photo.messageId === null ? [] : [[photo.messageId, photo] as const],
    ),
  );
}

export interface PhotoStore {
  readonly blobs: PhotoBlobs;
  /** Keeps an upload, once for its client key and within the day's limits (create above). */
  create(input: NewPhoto): Promise<Uploaded>;
  byId(id: string): Promise<Photo | null>;
  /** The person's photo made with this client key, or null. */
  byClientKey(personId: PersonId, clientKey: string): Promise<Photo | null>;
  /** Whether the person's uploads in the last day leave room for `adding` bytes more. */
  hasRoom(personId: PersonId, at: Date, adding: number): Promise<boolean>;
  /** The ids of the photos past their time (at most 500 a call). */
  expired(at: Date): Promise<string[]>;
  /** Forgets the upload counts older than a day. */
  forgetUploads(at: Date): Promise<void>;
  /** The group's photos sent with room messages, by the message's id. */
  byMessage(groupId: string, messageIds: readonly string[]): Promise<ReadonlyMap<string, Photo>>;
  /** In the report's transaction: a copy of the photo's picture kept with it, for its life. */
  keepForReport(tx: Queryable, reportId: string, photoId: string): Promise<void>;
  /** The picture on a member's check-in for a day, or null. */
  checkInPhoto(memberId: string, day: string): Promise<PhotoRef | null>;
  attachToChat(ask: attach.ChatAttach): Promise<attach.Attached<string>>;
  attachToCheckIn(ask: attach.CheckInAttach): Promise<attach.Attached<PhotoRef>>;
  detachFromCheckIn(ask: attach.InGroup & Readonly<{ day: string }>): Promise<void>;
  attachToCoach(photoId: string, personId: PersonId, at: Date): Promise<Photo | null>;
  /** Lets go of a coach mark made for a turn that never reached Chef. */
  unmarkCoach(photoId: string): Promise<void>;
  claimForMessage(
    ask: attach.InGroup & Readonly<{ photoId: string; alt: string | null }>,
  ): Promise<Photo | null>;
  settleMessage(photoId: string, messageId: string | null): Promise<void>;
  /** Deletes the photo and takes back what shows it; the photo as it was, or null. */
  takeBack(photoId: string, at: Date): Promise<Photo | null>;
}

async function keepForReport(
  blobs: PhotoBlobs,
  tx: Queryable,
  reportId: string,
  photoId: string,
): Promise<void> {
  const bytes = await blobs.read(photoId, tx);
  if (bytes === null) return;
  const key = randomUUID();
  await blobs.put(key, bytes, tx);
  await tx.query(
    'INSERT INTO report_pictures (report_id, blob_key) VALUES ($1, $2) ON CONFLICT (report_id) DO NOTHING',
    [reportId, key],
  );
}

export function createPhotoStore(db: Db, blobs: PhotoBlobs): PhotoStore {
  return Object.freeze({
    blobs,
    create: (input: NewPhoto) => create(db, blobs, input),
    byId: (id: string) => photoById(db, id),
    byClientKey: (personId: PersonId, clientKey: string) => byClientKey(db, personId, clientKey),
    hasRoom: async (personId: PersonId, at: Date, adding: number) =>
      !overLimit(await uploadsSince(db, personId, new Date(at.getTime() - DAY_MS)), adding),
    expired: (at: Date) => expiredOf(db, at),
    forgetUploads: async (at: Date): Promise<void> => {
      await db.query('DELETE FROM photo_uploads WHERE uploaded_at < $1', [
        new Date(at.getTime() - DAY_MS),
      ]);
    },
    byMessage: (groupId: string, messageIds: readonly string[]) =>
      forByMessage(db, groupId, messageIds),
    keepForReport: (tx: Queryable, reportId: string, photoId: string) =>
      keepForReport(blobs, tx, reportId, photoId),
    checkInPhoto: (memberId: string, day: string) => checkInPhotoOf(db, memberId, day),
    attachToChat: (ask: attach.ChatAttach) => attach.attachToChat(db, ask),
    attachToCheckIn: (ask: attach.CheckInAttach) => attach.attachToCheckIn(db, ask),
    detachFromCheckIn: (ask: attach.InGroup & Readonly<{ day: string }>) =>
      attach.detachFromCheckIn(db, ask),
    attachToCoach: (photoId: string, personId: PersonId, at: Date) =>
      attach.attachToCoach(db, photoId, personId, at),
    unmarkCoach: (photoId: string) => attach.unmarkCoach(db, photoId),
    claimForMessage: (ask: attach.InGroup & Readonly<{ photoId: string; alt: string | null }>) =>
      attach.claimForMessage(db, ask),
    settleMessage: (photoId: string, messageId: string | null) =>
      attach.settleMessage(db, photoId, messageId),
    takeBack: (photoId: string, at: Date) => attach.takeBack(db, photoId, at),
  });
}
