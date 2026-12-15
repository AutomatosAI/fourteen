// The files a photo leaves in the phone's cache (US-209), deleted as soon as they are not needed:
// what the camera or the picker handed over (the original, which can carry a place) once it has
// been redrawn or could not be (prepare.ts); and the redrawn preview once its draft is posted,
// removed or replaced, or the session ends (src/session/leave.ts). A delete that fails is logged by
// its class and never stops anything: the post, the removal or the leaving goes on. Only a file in
// the app's own cache is ever deleted (both modules write their files there), never a person's
// own photo wherever else it lives. Uses
// expo-file-system, which `expo` itself installs and links (no module of its own).

import { File, Paths } from 'expo-file-system';

import { logger } from '../lib/logger';

/** The previews of drafts not yet posted or let go. */
let previews: ReadonlySet<string> = new Set();

const classOf = (error: unknown): string => (error instanceof Error ? error.name : typeof error);

/** True for a file in the app's own cache: the only place a photo file is ever deleted from. */
function inOwnCache(uri: string): boolean {
  const cache = Paths.cache.uri;
  return uri.startsWith(cache.endsWith('/') ? cache : `${cache}/`);
}

/** Deletes the file, if it is there and in the app's own cache; never throws. */
export function deleteFile(uri: string): void {
  try {
    if (!inOwnCache(uri)) return;
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (error) {
    logger.warn('[photos] a photo file in the cache was not deleted', classOf(error));
  }
}

/** A redrawn photo's preview, held by a draft until it is posted or let go. */
export function holdPreview(uri: string): void {
  previews = new Set([...previews, uri]);
}

/** The draft is posted, removed or replaced: its preview goes. */
export function dropPreview(uri: string): void {
  previews = new Set([...previews].filter((each) => each !== uri));
  deleteFile(uri);
}

/** The session ends: every preview still held goes. */
export function dropAllPreviews(): void {
  const held = [...previews];
  previews = new Set();
  held.forEach(deleteFile);
}

/** The previews held now (for the tests). */
export function heldPreviews(): readonly string[] {
  return [...previews];
}
