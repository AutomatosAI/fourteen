// The foods of the library's recipes, kept ready (PRD-007), with the minute's jobs (jobs.ts), last: the
// library's list shows a figure on every recipe at once (book/library-view.ts), so their values are
// read ahead of it, not while a person waits. One run in ten asks: the foods never read, or not read
// for 30 days (read.ts), at most FOODS_A_RUN of them, a few at a time. Nothing about a person is
// read or sent: a food's number only.
//
// A food the copy does not have is asked for again each time, as its next sync may bring it. One that
// cannot be read is logged by its kind and holds up no other; when none of a few can, the copy is not
// answering and the run ends. What was read before stays, and the rest is asked for ten minutes later,
// beginning one food further on, so a few that always fail never keep the others waiting for good.
// Two servers at the same instant read the same foods twice and keep the same values. With
// CATALOGUE_URL not set nothing is read at all.

import { foodIdsOf } from '../book/library-view.js';
import type { AppDeps } from '../deps.js';
import { WgerError } from '../moves/transport.js';
import { FOODS_AT_ONCE, logCatalogueFailure, READ_AGAIN_MS, readFoods } from './read.js';

const MINUTE_MS = 60_000;
/** The job runs in one minute of this many. */
export const FOODS_EVERY_MINUTES = 10;
/** The most foods one run asks for: more than the library's recipes name between them today. */
export const FOODS_A_RUN = 200;

type Deps = Pick<AppDeps, 'catalogue' | 'chat' | 'log'>;

const isTheMinute = (now: Date): boolean => Math.floor(now.getTime() / MINUTE_MS) % FOODS_EVERY_MINUTES === 0;

/** The same foods, beginning one further on each run. */
function inTurn(ids: readonly number[], now: Date): readonly number[] {
  if (ids.length === 0) return ids;
  const start = Math.floor(now.getTime() / (FOODS_EVERY_MINUTES * MINUTE_MS)) % ids.length;
  return [...ids.slice(start), ...ids.slice(0, start)];
}

/** Whether the copy answered for the food; what it has of it is kept. */
async function wasRead(deps: Deps, id: number, now: Date): Promise<boolean> {
  try {
    await readFoods(deps, [id], now);
    return true;
  } catch (error) {
    if (!(error instanceof WgerError)) throw error;
    logCatalogueFailure(deps, error);
    return false;
  }
}

export async function readLibraryFoods(deps: Deps, now: Date): Promise<void> {
  if (deps.catalogue.client === null || !isTheMinute(now)) return;
  const ids = foodIdsOf(await deps.chat.bookLibrary.all());
  const kept = await deps.catalogue.store.kept(ids, new Date(now.getTime() - READ_AGAIN_MS));
  const unread = inTurn(ids.filter((id) => !kept.has(id)), now).slice(0, FOODS_A_RUN);
  for (let from = 0; from < unread.length; from += FOODS_AT_ONCE) {
    const some = await Promise.all(unread.slice(from, from + FOODS_AT_ONCE).map((id) => wasRead(deps, id, now)));
    if (!some.includes(true)) return;
  }
}
