// What the moves library's list shows, worked out from the server's pages (PRD-006). Pure.

import type { SearchAsk } from './api';
import type { LibrarySummary, SearchAnswer } from './schemas';
import { LIBRARY_COPY } from './strings';

/** Every move of the pages read so far, each once, in order. */
export function movesOf(pages: readonly SearchAnswer[] | undefined): readonly LibrarySummary[] {
  const all = (pages ?? []).flatMap((page) => page.moves);
  return all.filter((move, at) => all.findIndex((other) => other.id === move.id) === at);
}

/** The line under a move's name: its muscles, its kit and whether it has a picture. */
export function summaryOf(move: LibrarySummary): string {
  const parts = [
    move.muscles.join(', '),
    move.kit.join(', '),
    move.picture ? LIBRARY_COPY.hasPicture : '',
  ];
  return LIBRARY_COPY.summary(parts.filter((part) => part !== ''));
}

/** True when the person narrowed the list: words to find, a muscle or a kit. */
export const isNarrowed = (ask: SearchAsk): boolean =>
  ask.search.trim() !== '' || ask.muscle !== null || ask.kit !== null;
