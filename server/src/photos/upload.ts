// POST /v1/photos (signed in, behind the consent gate and the photos' own: photos/consent.ts). The
// body is the picture's bytes; docs/api.md, "Photos", has the rules.
//
// In order: the Idempotency-Key header (400 without one), a photo that key already made (200 with
// it, whatever the limits say now), the person's uploads in 24 hours (429), the body read with a hard limit of 2 MiB counted while it is read (413 the moment it is passed,
// nothing kept), what it is from its own first bytes (415 for anything but a JPEG; the
// Content-Type the phone sent decides nothing), its size from its frame header (413 for a side over
// 4,096 pixels), and every metadata segment taken out again (photos/jpeg.ts). Then it is kept, once
// for its key, with the limits counted again under the person's lock (store.ts): 201 with the
// photo, 200 with the one that key already made, or 429. No byte, no size and no key is logged.

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { photoNotSupported, photoTooLarge, uploadLimitReached } from './failures.js';
import { readJpeg } from './jpeg.js';
import { refOf, type Photo } from './store.js';

/** The most bytes an upload may be (2 MiB); the phone sends far less (1,600 pixels, JPEG). */
export const UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
/** The longest side a picture may have. */
export const SIDE_MAX_PX = 4096;
const LIMIT_WAIT_SECONDS = 3600;
const CLIENT_KEY = /^[A-Za-z0-9-]{1,128}$/;

type Deps = Pick<AppDeps, 'photos' | 'log' | 'now'>;

function clientKeyOf(req: Request): string {
  const key = req.get('idempotency-key');
  if (key === undefined || !CLIENT_KEY.test(key)) throw invalidRequest();
  return key;
}

/** The body, read up to `max` bytes: a 413 the moment it is passed, and the connection closed. */
export async function bodyUpTo(req: Request, res: Response, max: number): Promise<Buffer> {
  const refuse = () => {
    res.setHeader('Connection', 'close');
    req.pause();
    return photoTooLarge();
  };
  const declared = Number(req.get('content-length') ?? '0');
  if (Number.isFinite(declared) && declared > max) throw refuse();
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer | string>) {
    const piece = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    size += piece.length;
    if (size > max) throw refuse();
    chunks.push(piece);
  }
  return Buffer.concat(chunks);
}

function answerWith(res: Response, photo: Photo, status: 200 | 201): void {
  const { id, width, height } = refOf(photo);
  res.status(status).json({ photo: { id, width, height } });
}

/**
 * The upload. A client key already used answers its photo first (a retry of the day's last upload
 * is that photo, never 429); a person already at the limit is refused before the body is read; the
 * limits are counted again, for good, with the row's insert under the person's lock (store.ts).
 */
export function postPhoto(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const clientKey = clientKeyOf(req);
    const person = personOf(res);
    const at = deps.now();
    const earlier = await deps.photos.store.byClientKey(person.id, clientKey);
    if (earlier !== null) return answerWith(res, earlier, 200);
    if (!(await deps.photos.store.hasRoom(person.id, at, 0)))
      throw uploadLimitReached(LIMIT_WAIT_SECONDS);
    const read = readJpeg(await bodyUpTo(req, res, UPLOAD_MAX_BYTES));
    if (read.kind !== 'jpeg') throw photoNotSupported();
    if (read.width > SIDE_MAX_PX || read.height > SIDE_MAX_PX) throw photoTooLarge();
    const { width, height, bytes } = read;
    const kept = await deps.photos.store.create({
      personId: person.id,
      clientKey,
      width,
      height,
      bytes,
      at,
    });
    if (kept.kind === 'over_limit') throw uploadLimitReached(LIMIT_WAIT_SECONDS);
    if (kept.kind === 'created')
      deps.log.info('photo.uploaded', { person: person.id, requestId: requestIdOf(res) });
    answerWith(res, kept.photo, kept.kind === 'created' ? 201 : 200);
  };
}
