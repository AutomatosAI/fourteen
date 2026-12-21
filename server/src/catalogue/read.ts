// Foods read from Fourteen's own copy of wger's catalogue (client.ts) and kept (store.ts), a few at a
// time: for a recipe's figure as it is asked for (routes.ts), and for the library's recipes, ahead of
// their list (library-foods.ts).

import type { AppDeps } from '../deps.js';
import type { WgerError } from '../moves/transport.js';
import type { ReadFood } from './store.js';

/** A food is read from the copy again after this. */
export const READ_AGAIN_MS = 30 * 86_400_000;
/** Foods asked of the copy at once. */
export const FOODS_AT_ONCE = 5;

/** The foods not kept, read from the copy a few at a time. Each batch is kept as soon as it is read,
 * so a later failure does not throw away the reads that worked; a failure is a WgerError. */
export async function readFoods(deps: Pick<AppDeps, 'catalogue'>, ids: readonly number[], at: Date): Promise<ReadFood[]> {
  const { client, store } = deps.catalogue;
  if (client === null) return [];
  const read: ReadFood[] = [];
  for (let from = 0; from < ids.length; from += FOODS_AT_ONCE) {
    const some = ids.slice(from, from + FOODS_AT_ONCE);
    const values = await Promise.all(some.map((id) => client.food(id)));
    const batch = some.map((id, index) => ({ id, values: values[index] ?? null }));
    await store.keep(batch, at);
    read.push(...batch);
  }
  return read;
}

/** A failed read in the log: its kind and status only. */
export function logCatalogueFailure(deps: Pick<AppDeps, 'log'>, error: WgerError): void {
  deps.log.warn('catalogue.failed', { kind: error.kind, ...(error.status === null ? {} : { status: error.status }) });
}
