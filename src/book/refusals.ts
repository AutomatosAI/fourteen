// What a refused change to the book says (docs/api.md, The book): a full book (409 book_full), no
// group (404 no_group); anything else is the error taxonomy's own words. Pure.

import { isApiError, userMessage } from '../api/errors';
import { ITEM_COPY } from './strings';

export function bookRefusalWords(error: unknown): string {
  if (isApiError(error) && error.code === 'book_full') return ITEM_COPY.full;
  if (isApiError(error) && error.code === 'no_group') return ITEM_COPY.noGroup;
  return isApiError(error) ? userMessage(error) : ITEM_COPY.failed;
}
