// The dinners' calls (docs/api.md, Chef's dinners), through the one client, each answer parsed by
// zod (schemas.ts). A draft is a coach turn that can take minutes: it is sent as a stream with the
// drafts' own wait (src/book/api.ts DRAFT_WAIT_MS) and read whole. Its body is the person's choices
// and two lines, screened first (ask.ts). What is on the shopping list goes with the dinners; what
// is ticked never does (ticks.ts).

import { DRAFT_WAIT_MS } from '../book/api';
import type { ApiClient } from '../api/client';
import { isApiError } from '../api/errors';
import { parseJson } from '../api/json';
import type { DinnersAsk } from './ask';
import type { Dinners } from './content';
import { dinnerRoutes } from './routes';
import {
  dinnersReadOf,
  KeptDinnersSchema,
  NO_DINNERS,
  type DinnersRead,
  type KeptDinners,
} from './schemas';

/** A draft's answer: at most 49,152 bytes of dinners, with room for how they are written down. */
const DRAFT_MOST_BYTES = 512 * 1024;

export async function requestDinnersDraft(
  client: ApiClient,
  ask: DinnersAsk,
): Promise<DinnersRead> {
  const response = await client.stream(dinnerRoutes.draft, {
    body: ask,
    connectTimeoutMs: DRAFT_WAIT_MS,
  });
  const bytes = await response.bytes(DRAFT_MOST_BYTES);
  return dinnersReadOf(parseJson(new TextDecoder().decode(bytes))?.value);
}

/** The week's dinners; `none` when the server keeps none for it. */
export async function readDinners(client: ApiClient, week: string): Promise<KeptDinners> {
  try {
    return await client.request(dinnerRoutes.read, {
      params: { week },
      schema: KeptDinnersSchema,
    });
  } catch (error) {
    if (isApiError(error) && error.code === 'not_found') return NO_DINNERS;
    throw error;
  }
}

/** Keeps Chef's dinners for the week, in place of any there. */
export function keepDinners(
  client: ApiClient,
  week: string,
  content: Dinners,
): Promise<KeptDinners> {
  return client.request(dinnerRoutes.keep, {
    params: { week },
    body: { content, by: 'chef' },
    schema: KeptDinnersSchema,
  });
}

export function deleteDinners(client: ApiClient, week: string): Promise<void> {
  return client.request(dinnerRoutes.remove, { params: { week } });
}
