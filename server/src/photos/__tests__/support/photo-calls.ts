// The photo routes as the app calls them, for the tests, through the real app.

import { randomUUID } from 'node:crypto';

import type { Response as Injected } from 'light-my-request';
import { expect } from 'vitest';

import type { Harness } from '../../../__tests__/support/harness.js';
import type { Queryable } from '../../../people/db.js';
import type { Someone } from '../../../__tests__/support/people.js';
import { jpeg } from './jpegs.js';

export type Uploaded = Readonly<{ id: string; width: number; height: number }>;

export function upload(
  h: Harness,
  who: Someone,
  bytes: Buffer = jpeg(),
  key: string | null = randomUUID(),
  type = 'image/jpeg',
): Promise<Injected> {
  return h.request({
    method: 'POST',
    url: '/v1/photos',
    headers: {
      ...who.headers,
      'content-type': type,
      ...(key === null ? {} : { 'idempotency-key': key }),
    },
    payload: bytes,
  });
}

export async function uploaded(
  h: Harness,
  who: Someone,
  bytes: Buffer = jpeg(),
): Promise<Uploaded> {
  const answer = await upload(h, who, bytes);
  expect(answer.statusCode).toBe(201);
  return answer.json<{ photo: Uploaded }>().photo;
}

export function readPhoto(h: Harness, who: Someone, id: string): Promise<Injected> {
  return h.request({ method: 'GET', url: `/v1/photos/${id}`, headers: who.headers });
}

export function deletePhoto(h: Harness, who: Someone, id: string): Promise<Injected> {
  return h.request({ method: 'DELETE', url: `/v1/photos/${id}`, headers: who.headers });
}

export function postPhotoLine(h: Harness, who: Someone, payload: object): Promise<Injected> {
  return h.request({
    method: 'POST',
    url: '/v1/groups/current/chat/photos',
    headers: who.headers,
    payload,
  });
}

export function putCheckInPhoto(
  h: Harness,
  who: Someone,
  date: string,
  payload: object,
): Promise<Injected> {
  return h.request({
    method: 'PUT',
    url: `/v1/check-ins/${date}/photo`,
    headers: who.headers,
    payload,
  });
}

export function deleteCheckInPhoto(h: Harness, who: Someone, date: string): Promise<Injected> {
  return h.request({ method: 'DELETE', url: `/v1/check-ins/${date}/photo`, headers: who.headers });
}

/** How many pictures' bytes the database holds, and how many photos. */
export async function counts(db: Queryable): Promise<Readonly<{ blobs: number; photos: number }>> {
  const result = await db.query(
    'SELECT (SELECT count(*)::int FROM photo_blobs) AS blobs, (SELECT count(*)::int FROM photos) AS photos',
  );
  return result.rows[0] as { blobs: number; photos: number };
}
