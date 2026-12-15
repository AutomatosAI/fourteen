// The photos' job, run with the others every minute (jobs.ts): every photo 90 days old goes, and an
// upload never attached to anything goes after a day, each taken back as its person would take it
// back (its chat line, its place on a check-in), its picture with its row. Then the upload counts
// older than a day are forgotten. Twice at once deletes nothing more.

import type { AppDeps } from '../deps.js';

export async function expirePhotos(
  deps: Pick<AppDeps, 'photos' | 'log'>,
  now: Date,
): Promise<void> {
  const ids = await deps.photos.store.expired(now);
  for (const id of ids) await deps.photos.store.takeBack(id, now);
  await deps.photos.store.forgetUploads(now);
  if (ids.length > 0) deps.log.info('photos.expired', { count: ids.length });
}
