// The name the group calls the person (docs/api.md PUT /v1/me/name). The rule is the server's,
// in src/lib/typed-names.ts; the name is sent tidied (trimmed, NFC), and the server's answer is the
// name as kept.

import { z } from 'zod';

import type { ApiClient } from '../api/client';
import { tidy } from '../lib/typed-names';
import { onboardingRoutes } from './routes';

export { NAME_MOST, nameProblem, type NameProblem } from '../lib/typed-names';

/** The name as it is sent: trimmed at both ends, composed (NFC). */
export function nameToSend(typed: string): string {
  return tidy(typed);
}

const NameAnswerSchema = z.object({ displayName: z.string().min(1) });

export async function saveName(client: ApiClient, typed: string): Promise<string> {
  const answer = await client.request(onboardingRoutes.name, {
    body: { displayName: nameToSend(typed) },
    schema: NameAnswerSchema,
  });
  return answer.displayName;
}
