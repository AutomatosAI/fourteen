// A report of something with a picture (a photo line, a check-in with a photo, a message a picture
// went with) keeps a copy of that picture with the report (report_pictures), as the report keeps a
// message's words as they stood: if the photo is deleted later (by its person, with its line or
// check-in, when they leave or delete everything, or after 90 days), the named contact can still
// see what was reported. The copy goes when the report goes (REPORT_RETENTION_DAYS), never later.
// Nothing else is copied: no alt text, no caption beyond what the report already keeps.

import type { AppDeps } from '../deps.js';
import type { ReportTarget, WithReport } from '../safety/reports-store.js';

type Deps = Pick<AppDeps, 'photos' | 'chat'>;

export type Reported = Readonly<{
  groupId: string;
  target: ReportTarget;
  targetId: string;
}>;

async function photoIdOf(deps: Deps, reported: Reported): Promise<string | null> {
  if (reported.target === 'message') {
    return (
      (await deps.photos.store.byMessage(reported.groupId, [reported.targetId])).get(
        reported.targetId,
      )?.id ?? null
    );
  }
  return reported.target === 'event' ? linePhotoIdOf(deps, reported) : null;
}

async function linePhotoIdOf(deps: Deps, reported: Reported): Promise<string | null> {
  const line = await deps.chat.events.lineById(reported.groupId, reported.targetId);
  if (line?.type === 'photo') return line.data.photo.id;
  return line?.type === 'check_in' ? (line.data.photo?.id ?? null) : null;
}

/**
 * What a new report of this item keeps with it, in the report's own transaction: a copy of the
 * item's picture, when it has one; undefined when it has none.
 */
export async function reportedPictureOf(
  deps: Deps,
  reported: Reported,
): Promise<WithReport | undefined> {
  const photoId = await photoIdOf(deps, reported);
  if (photoId === null) return undefined;
  return (tx, reportId) => deps.photos.store.keepForReport(tx, reportId, photoId);
}
