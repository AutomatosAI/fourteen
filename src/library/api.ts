// The moves library's three calls (docs/api.md, The moves library), through the one client. The
// search's words go in a body, not an address: they are the person's own. A move's picture is read
// as a workout's are (src/moves/api.ts, readPicture).

import type { ApiClient } from '../api/client';
import { ApiError } from '../api/errors';
import { libraryRoutes } from './routes';
import {
  FiltersSchema,
  MoveAnswerSchema,
  SearchAnswerSchema,
  type Filters,
  type LibraryMove,
  type SearchAnswer,
} from './schemas';

/** What the person is looking for: words in the name (blank for any), and a muscle and a kit or none. */
export type SearchAsk = Readonly<{ search: string; muscle: string | null; kit: string | null }>;

export function searchLibrary(
  client: ApiClient,
  ask: SearchAsk,
  from: number,
): Promise<SearchAnswer> {
  const search = ask.search.trim();
  return client.request(libraryRoutes.search, {
    body: { search: search === '' ? null : search, muscle: ask.muscle, kit: ask.kit, from },
    schema: SearchAnswerSchema,
  });
}

export function readFilters(client: ApiClient): Promise<Filters> {
  return client.request(libraryRoutes.filters, { schema: FiltersSchema });
}

/** One move; a move that may not be shown is an invalid_response, as an unreadable answer is. */
export async function readLibraryMove(client: ApiClient, id: number): Promise<LibraryMove> {
  const { move } = await client.request(libraryRoutes.move, {
    params: { id },
    schema: MoveAnswerSchema,
  });
  if (move === null) throw new ApiError('invalid_response');
  return move;
}
