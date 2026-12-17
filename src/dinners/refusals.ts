// What a refused draft or a refused change to the dinners says (docs/api.md, Chef's dinners): the
// wording not agreed to yet (403 more_consent_required: the screen shows the step), a draft that
// could not be made (502 draft_failed), one that did not come in time, a week the server's clock
// does not take (400 invalid_request: the week is all of the body the phone does not check). Anything
// else is a private turn's own words (src/coaches/refusals.ts) or the taxonomy's. Pure.

import { isNoAnswer } from '../api/deadline';
import { isApiError, userMessage } from '../api/errors';
import { refusalOf } from '../coaches/refusals';
import { COACH_NAME } from '../coaches/strings';
import { PLAN_COPY } from './strings';

/** The server asks for the wording that names the dinners ("2027-05") first. */
export function needsWording(error: unknown): boolean {
  return isApiError(error) && error.code === 'more_consent_required';
}

const weekRefused = (error: unknown) => isApiError(error) && error.code === 'invalid_request';

export type DraftRefusal = Readonly<{ words: string; tryAgain: boolean }>;

export function draftRefusal(error: unknown, now?: number): DraftRefusal {
  if (isApiError(error) && error.code === 'draft_failed') {
    return { words: PLAN_COPY.couldNot, tryAgain: true };
  }
  if (isNoAnswer(error)) return { words: PLAN_COPY.tooSlow, tryAgain: true };
  if (weekRefused(error)) return { words: PLAN_COPY.weekGone, tryAgain: false };
  return refusalOf(error, COACH_NAME.chef, now);
}

/** Keeping or deleting the week's dinners refused. */
export function changeRefusalWords(error: unknown, now?: number): string {
  return weekRefused(error) ? PLAN_COPY.weekGone : userMessage(error, now);
}
