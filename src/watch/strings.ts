// The iPhone's words about the watch (PRD-009 US-909; docs/watch-link.md says when each is true). The
// watch's own are in look/strings.ts, which writes them into Swift.

import type { Asked, Result } from './port';

export const WATCH_COPY = Object.freeze({
  /** Under Sign out, Leave the group (the last one) and Delete all my data, while a watch is there. */
  leaving: 'Your watch is cleared too, with anything on it that has not reached this iPhone.',
  onWatch: 'On your watch',
  away: 'Your watch is out of reach. Nothing was changed.',
  silent: 'Your watch did not answer. Look on your watch.',
  carryOn: 'Carry on here',
  carryOnNote: 'Your watch is out of reach. You can carry on from here.',
  gaveWay: 'You started a later workout on your watch. That one carries on.',
  /** In the player, from when the watch says so until the finish itself has come. */
  finished: 'Finished on your watch',
  savedByWatch: 'Your watch saved this to Apple Health. It is checked in from there.',
});

const RESULTS: Readonly<Partial<Record<Result, string>>> = Object.freeze({
  late: 'That took too long. Nothing was changed.',
  not_here: 'Your watch no longer has this workout.',
  signed_out: 'Your watch has not caught up with this iPhone yet. Nothing was changed.',
  unread: 'The two apps are of different ages. Update Fourteen on your watch.',
});

/** What to say after an action asked of the watch; null when it was done. */
export function askedWords(asked: Asked): string | null {
  if (asked.kind === 'away') return WATCH_COPY.away;
  if (asked.kind === 'silent') return WATCH_COPY.silent;
  if (asked.result === 'done') return null;
  return RESULTS[asked.result] ?? WATCH_COPY.silent;
}
