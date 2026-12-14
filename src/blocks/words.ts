// The words for a refused block or unblock, by the server's code (docs/api.md, Block); anything
// else is the taxonomy's. Pure.

import { isApiError, userMessage } from '../api/errors';
import { BLOCK_REFUSALS } from './strings';

const WORDS: Readonly<Record<string, string>> = Object.freeze({
  member_not_found: BLOCK_REFUSALS.memberNotFound,
  no_group: BLOCK_REFUSALS.noGroup,
});

export function blockRefusal(error: unknown): string {
  const code = isApiError(error) ? error.code : undefined;
  return (code !== undefined && WORDS[code]) || userMessage(error);
}
