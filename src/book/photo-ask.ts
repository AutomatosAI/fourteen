// "What can I cook from this?" (PRD-004 US-415), apart from the screen: the photo sent once, and
// what each answer says. The photo is uploaded before the ask and its id kept, so asking again
// sends the same photo with the new choices (docs/api.md, A recipe from a photo) and never uploads
// it twice. Every refusal has its own words: the photo itself refused, no food in it (422
// picture_refused), gone (404 photo_not_found), the recipe held back by the safety gate, and too
// slow. A setting or a consent that changed on the server (400, 403) also has the person read
// again, so the screen shows what is true now. Pure over its port.

import { isNoAnswer } from '../api/deadline';
import { isApiError } from '../api/errors';
import { refusalOf } from '../coaches/refusals';
import { COACH_NAME } from '../coaches/strings';
import { photoOf, photoRefusalWords, uploadedDraft } from '../photos/draft';
import type { PhotoDraft, Upload } from '../photos/draft';
import type { Content } from './content';
import { stateOfError, stateOfRead, type DraftState } from './draft';
import type { DraftRead } from './schemas';
import { COOK_COPY } from './strings';

/** The photo's id on the server: uploaded on the first call, the same id after. */
export type SendPhoto = () => Promise<string>;

/** The upload failed: what was refused is the photo, before Chef was asked anything. */
export class PhotoNotSentError extends Error {
  constructor(readonly refusal: unknown) {
    super('the photo was not sent');
    this.name = 'PhotoNotSentError';
  }
}

export function photoSender(draft: PhotoDraft, upload: Upload): SendPhoto {
  let sent = draft;
  return async () => {
    try {
      sent = await uploadedDraft(sent, upload);
    } catch (error) {
      throw new PhotoNotSentError(error);
    }
    return photoOf(sent).photoId;
  };
}

type Failed = Extract<DraftState<never>, { kind: 'failed' }>;

const CHEF = COACH_NAME.chef;

const failed = (words: string, tryAgain: boolean): Failed => ({ kind: 'failed', words, tryAgain });

/** The refusals of the ask that a photo brings, by the server's code. */
const ASK_REFUSALS: Readonly<Record<string, Failed>> = Object.freeze({
  picture_refused: failed(COOK_COPY.noFood, false),
  photo_not_found: failed(COOK_COPY.gone, false),
  photos_consent_required: { ...failed(COOK_COPY.consent, true), personChanged: true },
  invalid_request: { ...failed(COOK_COPY.off, false), personChanged: true },
});

/** The photo refused as it was sent: its own words; Try again only where that could help. */
function notSent(refusal: unknown, now?: number): Failed {
  if (isApiError(refusal) && refusal.code === 'photos_consent_required') {
    return { ...failed(COOK_COPY.consent, true), personChanged: true };
  }
  return failed(photoRefusalWords(refusal, now), refusalOf(refusal, CHEF, now).tryAgain);
}

export function photoStateOfRead<T extends Content>(read: DraftRead<T>): DraftState<T> {
  if (read.kind === 'held') return failed(COOK_COPY.held, true);
  return stateOfRead(read, CHEF, 'recipe');
}

export function photoStateOfError(error: unknown, now?: number): DraftState<never> {
  if (error instanceof PhotoNotSentError) return notSent(error.refusal, now);
  if (isNoAnswer(error)) return failed(COOK_COPY.tooSlow, true);
  const own = isApiError(error) ? ASK_REFUSALS[error.code ?? ''] : undefined;
  return own ?? stateOfError<never>(error, CHEF, 'recipe', now);
}
