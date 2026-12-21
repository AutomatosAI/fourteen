// The moves library's job (PRD-006 US-602), with the minute's jobs (jobs.ts), after the pictures of
// the moves: one page of the copy a run (client.ts, PAGE_SIZE exercises), so the copy is asked two
// things a minute at most and a whole round of about a thousand moves takes some twenty minutes. A
// round starts about once a week; at its end, a move the copy no longer gives, or now gives under
// words or a licence that may not be shown, is deleted, with any picture no move uses. A round that
// kept no move, or under half the moves held, deletes nothing and is logged (`library.read_short`):
// the copy went wrong, the library stays (store.ts, KEPT_SHARE_MIN). Two servers never read at once
// (library/store.ts, `claim`), and a late write from a stalled one changes nothing. With CATALOGUE_URL
// not set nothing is read at all.
//
// A page that fails leaves what is kept as it was and is logged by its kind and offset; the same page
// is read again ten minutes later, or after a day when the copy turned the call away (401, 403, 429 or
// a 5xx). An empty first page is a failure too (client.ts).

import type { AppDeps } from '../deps.js';
import { turnedAway } from '../moves/job.js';
import { WgerError } from '../moves/transport.js';
import { PAGE_SIZE } from './client.js';

const DAY_MS = 86_400_000;
/** A round starts again after this. A little under a week, so it stays on its day. */
export const ROUND_EVERY_MS = 7 * DAY_MS - 3_600_000;
/** A claim holds this long: over the two calls' own time limits, under the minute between runs. */
export const LIBRARY_CLAIM_MS = 50_000;
/** How long before a page that failed is read again. */
export const RETRY_MS = 10 * 60_000;
/** How long nothing is read once the copy has turned a call away. */
export const LIBRARY_TURNED_AWAY_MS = DAY_MS;

type Deps = Pick<AppDeps, 'library' | 'log'>;

const after = (now: Date, ms: number): Date => new Date(now.getTime() + ms);

export async function refreshLibrary(deps: Deps, now: Date): Promise<void> {
  const { copy, store } = deps.library;
  if (copy === null) return;
  const claimed = await store.claim({ now, holdUntil: after(now, LIBRARY_CLAIM_MS), roundDueBefore: after(now, -ROUND_EVERY_MS) });
  if (claimed === null) return;
  try {
    const page = await copy.page(claimed.offset);
    await store.keep(page.moves, now);
    if (page.more) {
      await store.advance(claimed, claimed.offset + PAGE_SIZE, now);
      return;
    }
    const finished = await store.finish(claimed, now);
    if (!finished.fenced) return;
    if (finished.pruned) deps.log.info('library.read', { count: finished.kept });
    else deps.log.warn('library.read_short', { count: finished.kept });
  } catch (error) {
    if (!(error instanceof WgerError)) throw error;
    await store.hold(claimed, after(now, turnedAway(error) ? LIBRARY_TURNED_AWAY_MS : RETRY_MS));
    deps.log.warn('library.read_failed', { count: claimed.offset, kind: error.kind, ...(error.status === null ? {} : { status: error.status }) });
  }
}
