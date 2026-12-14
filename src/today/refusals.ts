// The words for a refusal from the season's-days routes (docs/api.md): each code the server names
// has words of its own; anything else is the error taxonomy's (src/api/errors.ts userMessage). The
// server's message is never shown: only its code is read. Pure.

import { isApiError, userMessage } from '../api/errors';
import { CHECK_IN_COPY, DRY_COPY } from './strings';

const codeOf = (error: unknown) => (isApiError(error) ? error.code : undefined);

/** True when the server could not be reached at all: the answer waits on the phone. */
export function isUnreachable(error: unknown): boolean {
  return isApiError(error) && error.kind === 'network';
}

/** What a refused dry answer says, for the day it named ("Thursday 14 January"). */
export function dryRefusalWords(error: unknown, day: string): string {
  switch (codeOf(error)) {
    case 'day_closed':
      return DRY_COPY.closed(day);
    case 'not_doing_dry':
      return DRY_COPY.notDoing;
    case 'not_in_season':
      return DRY_COPY.notInSeason;
    default:
      return isApiError(error) ? userMessage(error) : DRY_COPY.failed;
  }
}

/** What a refused check-in says. */
export function checkInRefusalWords(error: unknown): string {
  switch (codeOf(error)) {
    case 'session_not_finished':
      return CHECK_IN_COPY.notFinished;
    case 'day_closed':
      return CHECK_IN_COPY.dayClosed;
    case 'not_in_season':
      return CHECK_IN_COPY.notInSeason;
    default:
      return userMessage(error);
  }
}
