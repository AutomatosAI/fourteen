// Whose watch it is (docs/watch-link.md, Marks and every way of clearing). The mark is random and made
// from nothing of the person's. What is kept with it, to know them again after a session that ended by
// itself, is a print of their id: SHA-256 over the mark and the id, which answers "is it the same
// person" and nothing else. The same person keeps their mark, so the facts their watch held are theirs
// again; anybody else gets a new one, and the watch then clears itself. Pure over its ports.

import type { LinkEntry } from './kept';
import { HANDLED_MOST } from './messages-bodies';

export type MarkPorts = Readonly<{
  uuid: () => string;
  /** SHA-256, as hex. */
  digest: (text: string) => Promise<string>;
}>;

export const printOf = (ports: MarkPorts, mark: string, personId: string): Promise<string> =>
  ports.digest(`${mark}:${personId}`);

/** The entry for the person signed in now: theirs again, or a new one. */
export async function entryFor(
  kept: LinkEntry | null,
  personId: string,
  ports: MarkPorts,
): Promise<LinkEntry> {
  if (kept !== null && kept.print === (await printOf(ports, kept.mark, personId))) {
    return kept.ended ? { ...kept, ended: false } : kept;
  }
  const mark = ports.uuid();
  return { mark, print: await printOf(ports, mark, personId), handled: [], ended: false };
}

/** A fact handled, named last; the oldest goes past the most a note may name. */
export function withHandled(entry: LinkEntry, id: string): LinkEntry {
  const handled = [...entry.handled.filter((each) => each !== id), id].slice(-HANDLED_MOST);
  return { ...entry, handled };
}
