// A photo's one way to the server (US-209, R09): drawn afresh by expo-image-manipulator, its long
// side at most 1,600 px (size.ts), saved as a new JPEG. The redraw keeps only pixels: no EXIF, no
// GPS, no maker notes; every photo is redrawn, a small one too, so nothing picked is ever sent as
// it came. The redraw's bytes come back as base64 and are turned into bytes here; only a
// PreparedPhoto can be uploaded (api.ts uploadPhoto takes no other type), and only this file makes one.
// src/release/__tests__/upload-audit.test.ts holds this file as the only one that redraws, and
// src/photos/__tests__/pipeline.test.ts proves every path redraws before anything is sent. The
// file that was picked is deleted from the cache as soon as the redraw is done or has failed (a
// camera's original can carry a place); the redrawn file is held as the draft's preview
// (files.ts) until the draft is posted or let go.

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { bytesOfText, looksLikeJpeg } from './base64';
import { deleteFile, dropPreview, holdPreview } from './files';
import type { Picked } from './picker';
import { JPEG_QUALITY, resizeFor } from './size';

declare const preparedMark: unique symbol;

/** A photo drawn afresh: its bytes (a new JPEG), its size, and the new file to preview. */
export type PreparedPhoto = Readonly<{
  bytes: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
  previewUri: string;
  readonly [preparedMark]: true;
}>;

/** Why a photo could not be readied: it could not be drawn, or came back as no JPEG. */
export class PhotoUnreadableError extends Error {
  constructor(options?: { cause?: unknown }) {
    super('The photo could not be redrawn', options);
    this.name = 'PhotoUnreadableError';
  }
}

async function redraw(picked: Picked) {
  const context = ImageManipulator.manipulate(picked.uri);
  try {
    const resize = resizeFor(picked);
    const sized = resize === null ? context : context.resize(resize);
    const image = await sized.renderAsync();
    try {
      return await image.saveAsync({
        format: SaveFormat.JPEG,
        compress: JPEG_QUALITY,
        base64: true,
      });
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

/** The picked photo, redrawn as a new JPEG with no metadata; refused when it cannot be. */
export async function preparePhoto(picked: Picked): Promise<PreparedPhoto> {
  let saved: Awaited<ReturnType<typeof redraw>>;
  try {
    saved = await redraw(picked);
  } catch (cause) {
    throw new PhotoUnreadableError({ cause });
  } finally {
    deleteFile(picked.uri);
  }
  const bytes = saved.base64 === undefined ? new Uint8Array() : bytesOfText(saved.base64);
  if (!looksLikeJpeg(bytes)) {
    dropPreview(saved.uri);
    throw new PhotoUnreadableError();
  }
  holdPreview(saved.uri);
  return {
    bytes,
    width: saved.width,
    height: saved.height,
    previewUri: saved.uri,
  } as PreparedPhoto;
}
