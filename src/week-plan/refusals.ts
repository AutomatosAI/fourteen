// What a refused change to the week says (docs/api.md, The week plan): a day that has gone (409
// day_closed), a week the server's clock does not take (400 invalid_request: the week is all of the
// body the phone does not check). Anything else is the taxonomy's words. The wording not agreed to
// yet (403 more_consent_required) is never words: the step is shown (src/consent/MoreFirst.tsx).
// Pure.

import { isApiError, userMessage } from '../api/errors';
import { WEEK_PLAN_COPY } from './strings';

export function weekRefusalWords(error: unknown, now?: number): string {
  if (isApiError(error) && error.code === 'day_closed') return WEEK_PLAN_COPY.dayClosed;
  if (isApiError(error) && error.code === 'invalid_request') return WEEK_PLAN_COPY.weekClosed;
  return userMessage(error, now);
}
