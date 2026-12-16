// What a refused turn says (docs/api.md, Limits for coach turns): the coach still answering (409
// turn_in_progress: the text stays in the box), the most for today (429 limit_reached: when to try
// again, from Retry-After), and Automatos busy or down (503 automatos_busy, 502
// automatos_unavailable: the one fixed sentence and Try again). Anything else is the taxonomy's own
// words (src/api/errors.ts). A picture refused (US-209: too large, not a photo, gone, or one Chef
// could not use, 422 picture_refused) says so in its own plain line and offers no Try again: the
// same picture would be refused again. A turn refused for want of the health wording (403
// health_consent_required, US-305) says the switch is off now; the thread shows the step. Pure.

import { isApiError, userMessage } from '../api/errors';
import { COACH_WEEK_COPY } from '../coach-week/strings';
import { photoRefusalWords } from '../photos/draft';
import { THREAD_COPY } from './strings';

export type Refusal = Readonly<{ words: string; tryAgain: boolean }>;

const BUSY_CODES: ReadonlySet<string> = new Set(['automatos_busy', 'automatos_unavailable']);
const PICTURE_CODES: ReadonlySet<string> = new Set([
  'photo_too_large',
  'photo_not_supported',
  'photo_not_found',
  'picture_refused',
]);

/** A refusal its code alone settles: a picture refused, the coach still answering, Automatos busy. */
function byCode(code: string, error: unknown, coachName: string, now?: number): Refusal | null {
  if (PICTURE_CODES.has(code)) return { words: photoRefusalWords(error, now), tryAgain: false };
  if (code === 'turn_in_progress') {
    return { words: THREAD_COPY.stillAnswering(coachName), tryAgain: false };
  }
  if (BUSY_CODES.has(code)) return { words: THREAD_COPY.couldNotReply, tryAgain: true };
  if (code === 'health_consent_required') {
    return { words: COACH_WEEK_COPY.consentNeeded, tryAgain: false };
  }
  return null;
}

export function refusalOf(error: unknown, coachName: string, now?: number): Refusal {
  const code = isApiError(error) ? error.code : undefined;
  const known = code === undefined ? null : byCode(code, error, coachName, now);
  if (known !== null) return known;
  const limit = isApiError(error) && error.kind === 'limit';
  return { words: userMessage(error, now), tryAgain: !limit };
}
