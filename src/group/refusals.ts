// The words for a refusal from the group and invite routes (docs/api.md): each code the server
// names has words of its own (GROUP_REFUSALS); a limit says roughly when to try again; anything
// else is the error taxonomy's (src/api/errors.ts userMessage). The server's message is never
// shown: only its code is read. Pure.

import { isApiError, userMessage } from '../api/errors';
import { GROUP_REFUSALS } from './strings';

/** The server's codes this feature switches on, each to its words. */
const WORDS: Readonly<Record<string, string>> = Object.freeze({
  invite_not_found: GROUP_REFUSALS.inviteNotFound,
  group_full: GROUP_REFUSALS.groupFull,
  already_in_group: GROUP_REFUSALS.alreadyInGroup,
  too_many_groups: GROUP_REFUSALS.tooManyGroups,
  name_required: GROUP_REFUSALS.nameRequired,
  owner_only: GROUP_REFUSALS.ownerOnly,
  no_group: GROUP_REFUSALS.noGroup,
  name_taken: GROUP_REFUSALS.nameTaken,
  season_overlaps: GROUP_REFUSALS.seasonOverlaps,
  season_waiting: GROUP_REFUSALS.seasonWaiting,
  season_started: GROUP_REFUSALS.seasonStarted,
  season_not_found: GROUP_REFUSALS.seasonNotFound,
  season_date_passed: GROUP_REFUSALS.seasonDatePassed,
  season_ended: GROUP_REFUSALS.seasonEnded,
});

/** The server's code on an ApiError, if it sent one. */
export function refusalCode(error: unknown): string | undefined {
  return isApiError(error) ? error.code : undefined;
}

/**
 * What to show for a failed group or invite call. A limit (429 limit_reached) says when to try
 * again, from its Retry-After, against `now`; a named code its own words; else the taxonomy's.
 */
export function refusalWords(error: unknown, now?: number): string {
  if (isApiError(error) && error.kind === 'limit') {
    return error.retryAt === null && error.retryAfterSeconds === undefined
      ? GROUP_REFUSALS.limitReached
      : userMessage(error, now);
  }
  const code = refusalCode(error);
  return (code !== undefined && WORDS[code]) || userMessage(error, now);
}

/** True when the code no longer names a group (never existed, expired, cancelled or replaced). */
export function isInviteGone(error: unknown): boolean {
  return refusalCode(error) === 'invite_not_found';
}
