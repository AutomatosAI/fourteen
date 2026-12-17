// The programmes' calls (docs/api.md, Programmes), through the one client, each answer parsed by zod
// (schemas.ts). A draft is a coach turn, and a long one: the server ends it within 4 minutes, so it
// is waited for a little longer than that and read whole. Its body is the person's choices and their
// one line, screened first (ask.ts). Nothing here carries a step, a hit or a kilo: where the person
// is in a programme is the phone's alone (steps/record.ts; src/api/__tests__/request-bodies.test.ts).

import type { ApiClient } from '../api/client';
import { parseJson } from '../api/json';
import type { WorkoutAsk } from '../book/api';
import type { Programme } from './content';
import { programmeRoutes } from './routes';
import {
  draftReadOf,
  KeptAnswerSchema,
  ProgrammesSchema,
  type DraftRead,
  type ProgrammeItem,
} from './schemas';

/** Both of Trainer's asks end within the server's 4 minutes; then the answer has to arrive. */
export const PROGRAMME_WAIT_MS = 4 * 60_000 + 15_000;
/** At most 49,152 bytes as kept; its JSON escaped and with room to spare is far under this. */
const DRAFT_MOST_BYTES = 512 * 1024;

export type ProgrammeAsk = Exclude<WorkoutAsk, Readonly<{ text: string }>> &
  Readonly<{ weeks: 4 | 5 | 6; sessionsAWeek: 1 | 2 | 3 | 4 | 5 }>;

export async function requestProgrammeDraft(
  client: ApiClient,
  ask: ProgrammeAsk,
): Promise<DraftRead> {
  const { weeks, sessionsAWeek, minutes, kit, focus, note } = ask;
  const response = await client.stream(programmeRoutes.draft, {
    body: { weeks, sessionsAWeek, minutes, kit, focus, note },
    connectTimeoutMs: PROGRAMME_WAIT_MS,
  });
  const bytes = await response.bytes(DRAFT_MOST_BYTES);
  return draftReadOf(parseJson(new TextDecoder().decode(bytes))?.value);
}

export function readProgrammes(client: ApiClient): Promise<ProgrammeItem[]> {
  return client.request(programmeRoutes.read, { schema: ProgrammesSchema });
}

/** Keeps Trainer's draft as it was written: the same one twice is kept once. */
export function keepProgramme(client: ApiClient, programme: Programme): Promise<ProgrammeItem> {
  return client.request(programmeRoutes.add, {
    body: { content: programme, by: 'trainer' },
    schema: KeptAnswerSchema,
  });
}

export function deleteProgramme(client: ApiClient, id: string): Promise<void> {
  return client.request(programmeRoutes.remove, { params: { id } });
}
