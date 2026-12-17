// What a refused telling, or taking back, says (docs/api.md, Big nights): a night that has gone or is
// too far ahead on the group's clock (409 day_closed), else the taxonomy's words. The wording not
// agreed to yet is never words: the lines are shown (src/consent/MoreFirst.tsx). Pure.

import { isApiError, userMessage } from '../api/errors';
import { BIG_NIGHT_COPY } from './strings';

export function nightRefusalWords(error: unknown, now?: number): string {
  return isApiError(error) && error.code === 'day_closed'
    ? BIG_NIGHT_COPY.dayClosed
    : userMessage(error, now);
}
