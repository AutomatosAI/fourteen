// What a refused change to the programmes says (docs/api.md, Programmes): five already kept (409
// programmes_full); anything else is the error taxonomy's own words. Pure.

import { isApiError, userMessage } from '../api/errors';
import { PROGRAMME_COPY } from './strings';

export function programmeRefusalWords(error: unknown): string {
  if (!isApiError(error)) return PROGRAMME_COPY.failed;
  return error.code === 'programmes_full' ? PROGRAMME_COPY.full : userMessage(error);
}
