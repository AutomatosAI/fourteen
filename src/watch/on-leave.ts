// The watch cleared as the session is left (docs/watch-link.md, Marks and every way of clearing). The
// one leave path (src/session/leave.ts) calls leaveWatch once, after the phone's own copy has gone: the
// link sends its clear and, when the session ended by itself, keeps the mark for the same person
// coming back. It is after, because the leave empties the store that the mark is kept in; from the
// leave's first step the link takes nothing and sends nothing of the person's (desk.ts). A leave that
// finishes deleting everything the person has is not a session that ended by itself, whatever path it
// takes: `deleting` says so, and then everything goes. This file imports nothing of the phone's, so the
// leave's tests load it. app-link.ts puts the link here.

import { logger } from '../lib/logger';
import type { HowLeft } from './link';

type Leaver = Readonly<{
  leave: (how: HowLeft) => void;
  /** Delete all my data is under way for the person here (src/erase). */
  deleting: () => boolean;
}>;

let leaver: Leaver | null = null;

export function whenLeaving(next: Leaver | null): void {
  leaver = next;
}

/** Never throws: nothing stops the person leaving. */
export function leaveWatch(how: HowLeft): void {
  if (leaver === null) return;
  try {
    leaver.leave(leaver.deleting() ? 'left' : how);
  } catch (error) {
    logger.warn(
      '[watch] the watch was not cleared',
      error instanceof Error ? error.name : typeof error,
    );
  }
}
