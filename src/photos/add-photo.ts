// Adding a photo (US-209), the steps without the screen: a person who agreed before photos
// ("2027-01") is first shown only the lines photos add and agrees to "2027-02"; then the camera
// or the system's picker; then the redraw (prepare.ts) and a draft with its Idempotency-Key, made
// once here. Pure over its ports.

import type { Me } from '../onboarding/me';
import { newDraft, type PhotoDraft } from './draft';
import type { Picked, PickOutcome, PickSource } from './picker';
import type { PreparedPhoto } from './prepare';
import { PHOTO_COPY } from './strings';

/** True until the person has agreed to the wording with photos. */
export function needsPhotoConsent(me: Pick<Me, 'consent'>): boolean {
  return !me.consent.photos;
}

export type AddPorts = Readonly<{
  pick: (source: PickSource) => Promise<PickOutcome>;
  prepare: (picked: Picked) => Promise<PreparedPhoto>;
  newKey: () => string;
}>;

export type AddOutcome =
  | Readonly<{ kind: 'draft'; draft: PhotoDraft }>
  | Readonly<{ kind: 'cancelled' }>
  | Readonly<{ kind: 'problem'; words: string }>;

/** One photo picked and redrawn, as a draft; never the photo as it came. */
export async function addPhoto(source: PickSource, ports: AddPorts): Promise<AddOutcome> {
  let outcome: PickOutcome;
  try {
    outcome = await ports.pick(source);
  } catch {
    return { kind: 'problem', words: PHOTO_COPY.unreadable };
  }
  if (outcome.kind === 'cancelled') return { kind: 'cancelled' };
  if (outcome.kind === 'denied') return { kind: 'problem', words: PHOTO_COPY.cameraDenied };
  try {
    const photo = await ports.prepare(outcome.photo);
    return { kind: 'draft', draft: newDraft(photo, ports.newKey()) };
  } catch {
    return { kind: 'problem', words: PHOTO_COPY.unreadable };
  }
}
