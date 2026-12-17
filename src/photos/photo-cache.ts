// Photos read back from the server, held in memory only (US-209): never in the persisted query
// cache, never on disk. At most PHOTOS_HELD at once (the least recently drawn goes first), one read
// at a time for each photo, and all of it gone when the person leaves the session (a new session
// generation starts an empty cache, src/session/generation.ts) or the group (forgetSessionPhotos, a
// step of the chat's clearing). A read in flight then lands in the cache that was let go, never in
// the new one. Pure over the read it is handed.

import { currentGeneration } from '../session/generation';
import { jpegDataUri } from './base64';

export const PHOTOS_HELD = 40;

export type ReadBytes = (id: string) => Promise<Uint8Array>;

export type PhotoCache = Readonly<{
  /** A photo's data address: held, or read now (one read for every caller at once). */
  uriOf: (id: string, read: ReadBytes) => Promise<string>;
  /** Held now, without reading. */
  held: (id: string) => string | undefined;
  /** A deleted photo goes at once. */
  forget: (id: string) => void;
}>;

/** `toUri` makes the data address: a photo is always a JPEG; a move's picture may be a PNG. */
export function createPhotoCache(
  most: number = PHOTOS_HELD,
  toUri: (bytes: Uint8Array) => string = jpegDataUri,
): PhotoCache {
  let held = new Map<string, string>();
  const reading = new Map<string, Promise<string>>();
  const keep = (id: string, uri: string) => {
    const next = new Map([...held].filter(([key]) => key !== id));
    next.set(id, uri);
    held = next.size > most ? new Map([...next].slice(next.size - most)) : next;
  };
  const uriOf = (id: string, read: ReadBytes): Promise<string> => {
    const found = held.get(id);
    if (found !== undefined) {
      keep(id, found);
      return Promise.resolve(found);
    }
    const running = reading.get(id);
    if (running !== undefined) return running;
    const started = read(id)
      .then((bytes) => {
        const uri = toUri(bytes);
        keep(id, uri);
        return uri;
      })
      .finally(() => reading.delete(id));
    reading.set(id, started);
    return started;
  };
  return Object.freeze({
    uriOf,
    held: (id: string) => held.get(id),
    forget: (id: string) => {
      held = new Map([...held].filter(([key]) => key !== id));
    },
  });
}

let made: Readonly<{ generation: number; cache: PhotoCache }> | null = null;

/** The person is no longer in the group: the photos held, and every read in flight, are let go. */
export function forgetSessionPhotos(): void {
  made = null;
}

/** This session's photos; a leave (a new generation) starts an empty cache. */
export function sessionPhotos(): PhotoCache {
  const generation = currentGeneration();
  if (made === null || made.generation !== generation) {
    made = { generation, cache: createPhotoCache() };
  }
  return made.cache;
}
