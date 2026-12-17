// The goal's refusals in plain words, by the server's code; anything else in its kind's words
// (src/api/errors.ts). Pure.

import { isApiError, userMessage } from '../api/errors';
import { GOAL_REFUSALS } from './strings';

const WORDS: Readonly<Record<string, string>> = Object.freeze({
  owner_only: GOAL_REFUSALS.ownerOnly,
  no_goal: GOAL_REFUSALS.noGoal,
  no_group: GOAL_REFUSALS.noGroup,
});

export function goalRefusal(error: unknown, now?: number): string {
  const code = isApiError(error) ? error.code : undefined;
  return (code !== undefined && WORDS[code]) || userMessage(error, now);
}
