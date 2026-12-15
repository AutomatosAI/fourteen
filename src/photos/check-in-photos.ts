// A photo on the person's check-in (US-209, PUT and DELETE /v1/check-ins/{date}/photo): uploaded
// once (draft.ts), then put on the check-in of that day; and which day's check-in carries the
// person's photo, as this phone added it this session (Today offers Remove for it). The record is
// memory only and goes with a leave (a new session generation), or when the person is no longer in
// the group (forgetDayPhotos, a step of the chat's clearing); a put in flight then writes into the
// record that was let go. Pure over the client.

import type { ApiClient } from '../api/client';
import { memoryStore, type MemoryStore } from '../lib/memory-store';
import { currentGeneration } from '../session/generation';
import { putCheckInPhoto, removeCheckInPhoto, uploadPhoto } from './api';
import { photoOf, uploadedDraft, type PhotoDraft } from './draft';
import type { PhotoRef } from './schemas';

/** Each day's check-in photo this phone added, by the day (YYYY-MM-DD). */
export type DayPhotos = Readonly<Record<string, PhotoRef>>;

let made: Readonly<{ generation: number; store: MemoryStore<DayPhotos> }> | null = null;

/** The person is no longer in the group: the record is let go. */
export function forgetDayPhotos(): void {
  made = null;
}

/** This session's record; a leave starts it empty. */
export function sessionDayPhotos(): MemoryStore<DayPhotos> {
  const generation = currentGeneration();
  if (made === null || made.generation !== generation) {
    made = { generation, store: memoryStore<DayPhotos>({}) };
  }
  return made.store;
}

const without = (photos: DayPhotos, date: string): DayPhotos =>
  Object.fromEntries(Object.entries(photos).filter(([day]) => day !== date));

/** The draft uploaded (once) and put on the check-in of `date`; recorded for Today. */
export async function attachToCheckIn(
  client: ApiClient,
  date: string,
  draft: PhotoDraft,
  store: MemoryStore<DayPhotos> = sessionDayPhotos(),
): Promise<PhotoRef> {
  const uploaded = await uploadedDraft(draft, (photo, key) => uploadPhoto(client, photo, key));
  const photo = await putCheckInPhoto(client, date, photoOf(uploaded));
  store.update((photos) => ({ ...photos, [date]: photo }));
  return photo;
}

/** The photo taken off the check-in of `date`. */
export async function detachFromCheckIn(
  client: ApiClient,
  date: string,
  store: MemoryStore<DayPhotos> = sessionDayPhotos(),
): Promise<void> {
  await removeCheckInPhoto(client, date);
  store.update((photos) => without(photos, date));
}
