// The words for a name the person typed (PUT /v1/me/name): the phone's own check first
// (name.ts), then the server's refusals: 400 invalid_request reads as the characters rule, and 409
// name_taken (another current member of their group holds the name) as its own line. Anything
// else is the error taxonomy's (src/api/errors.ts). Shared by the name step and a join that met a
// taken name. Pure.

import { isApiError, userMessage } from '../api/errors';
import type { NameProblem } from './name';
import { NAME_COPY } from './strings';

const PROBLEM_WORDS: Readonly<Record<Exclude<NameProblem, null>, string>> = Object.freeze({
  empty: NAME_COPY.empty,
  long: NAME_COPY.long,
  characters: NAME_COPY.characters,
  noLetter: NAME_COPY.noLetter,
});

/** The words for a problem the phone found, or undefined when there is none. */
export function problemWords(problem: NameProblem): string | undefined {
  return problem === null ? undefined : PROBLEM_WORDS[problem];
}

/** The words for the server's refusal of a name. */
export function nameRefusal(error: unknown, now?: number): string {
  if (isApiError(error) && error.code === 'invalid_request') return NAME_COPY.characters;
  if (isApiError(error) && error.code === 'name_taken') return NAME_COPY.taken;
  return userMessage(error, now);
}
