// A photo's row as the server reads it (photos), checked with zod, and the reads every part of
// photos/ shares. Never the bytes: they are behind the PhotoBlobs port (blobs.ts).

import { z } from 'zod';

import type { Queryable } from '../people/db.js';

export const PHOTO_USES = ['chat', 'check_in', 'coach', 'message'] as const;
export type PhotoUse = (typeof PHOTO_USES)[number];

/** What a line or an answer says about a photo: never its person, its group or its bytes. */
export type PhotoRef = Readonly<{ id: string; alt: string | null; width: number; height: number }>;

export type Photo = PhotoRef &
  Readonly<{
    personId: string;
    use: PhotoUse | null;
    groupId: string | null;
    memberId: string | null;
    day: string | null;
    lineId: string | null;
    messageId: string | null;
    createdAt: Date;
  }>;

const PhotoRow = z.object({
  id: z.string(),
  person_id: z.string(),
  width: z.number().int(),
  height: z.number().int(),
  alt: z.string().nullable(),
  use: z.enum(PHOTO_USES).nullable(),
  group_id: z.string().nullable(),
  member_id: z.string().nullable(),
  day: z.string().nullable(),
  line_id: z.string().nullable(),
  message_id: z.string().nullable(),
  created_at: z.date(),
});

export const PHOTO_COLUMNS =
  'id::text AS id, person_id, width, height, alt, use, group_id::text AS group_id, member_id::text AS member_id, ' +
  "to_char(day, 'YYYY-MM-DD') AS day, line_id::text AS line_id, message_id, created_at";

export function photoOf(row: unknown): Photo {
  const parsed = PhotoRow.parse(row);
  return {
    id: parsed.id,
    alt: parsed.alt,
    width: parsed.width,
    height: parsed.height,
    personId: parsed.person_id,
    use: parsed.use,
    groupId: parsed.group_id,
    memberId: parsed.member_id,
    day: parsed.day,
    lineId: parsed.line_id,
    messageId: parsed.message_id,
    createdAt: parsed.created_at,
  };
}

export const refOf = (photo: PhotoRef): PhotoRef => ({
  id: photo.id,
  alt: photo.alt,
  width: photo.width,
  height: photo.height,
});

export async function photoById(q: Queryable, id: string): Promise<Photo | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const result = await q.query(`SELECT ${PHOTO_COLUMNS} FROM photos WHERE id = $1`, [id]);
  return result.rows[0] === undefined ? null : photoOf(result.rows[0]);
}

/** The picture on the member's check-in for the day, for its line, or null. */
export async function checkInPhotoOf(
  q: Queryable,
  memberId: string,
  day: string,
): Promise<PhotoRef | null> {
  const found = await q.query(
    `SELECT ${PHOTO_COLUMNS} FROM photos WHERE member_id = $1 AND day = $2 AND use = 'check_in'`,
    [memberId, day],
  );
  return found.rows[0] === undefined ? null : refOf(photoOf(found.rows[0]));
}
