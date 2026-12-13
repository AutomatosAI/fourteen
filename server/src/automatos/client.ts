// The one caller of Automatos, with the product's one server key. This slice makes one call:
// recording a person's consent.
//
//   PUT {AUTOMATOS_API_URL}/api/memory/end-users/{person id}
//   Authorization: Bearer <server key>          (the key's scope: memory:write)
//   {"consent": true, "retention_days": <AUTOMATOS_RETENTION_DAYS>}
//   200 {"end_user_id", "retention_days", "consent_recorded_at"}
//
// as Automatos core serves it (orchestrator/api/end_user_memory.py `record_consent`, PRD-274 Wave 3).
// The call is idempotent: sending it again for the same person updates the same record, so a retry
// after a failure is safe. Any other answer (401/403 for the key, 409 while the person is being
// erased, 422, 429, a 5xx) is a failure the route answers 502 automatos_unavailable.
//
// Every call has a time limit covering the answer and its body. The key goes in the Authorization
// header and nowhere else; a redirect is never followed, so the key never goes to another address.
// A refusal's body is thrown away unread, and a success is read by the fields the route names
// only: nothing Automatos sends reaches the app. Nothing here logs or retries: the caller logs the
// failure's kind, status and time (errors.ts).

import { z } from 'zod';

import type { PersonId } from '../people/ids.js';
import { AutomatosError, type AutomatosFailure } from './errors.js';

/** A `fetch` the client may be given in place of the global one (the tests' fake). */
export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export const DEFAULT_TIMEOUT_MS = 10_000;
/** A consent answer is a few dozen bytes; anything far longer is not one. */
const ANSWER_MAX_CHARS = 16_384;
const END_USERS_PATH = '/api/memory/end-users';

export type AutomatosOptions = Readonly<{
  /** The Automatos API's https address (AUTOMATOS_API_URL). */
  apiUrl: string;
  /** The product's server key (AUTOMATOS_SERVER_KEY). */
  serverKey: string;
  /** Days Automatos keeps the person's memories (AUTOMATOS_RETENTION_DAYS). */
  retentionDays: number;
  fetch?: FetchLike;
  timeoutMs?: number;
  now?: () => number;
}>;

export interface Automatos {
  /** Records the person's consent, with the product's retention. Throws an AutomatosError. */
  recordConsent(personId: PersonId): Promise<void>;
}

type Call = Readonly<{ method: 'PUT'; path: string; body: unknown }>;

type Answer = Readonly<{ status: number; text: string }>;

const ConsentAnswer = z.object({ end_user_id: z.string() });

/** What fetch's failure was: the time limit, or anything else on the way. */
function failureOf(signal: AbortSignal): AutomatosFailure {
  return signal.aborted ? 'timeout' : 'network';
}

async function discard(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // the body is not wanted; a failure to cancel it changes nothing about the refusal
  }
}

function requestOf(options: AutomatosOptions, call: Call, signal: AbortSignal): RequestInit {
  return {
    method: call.method,
    headers: {
      Authorization: `Bearer ${options.serverKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(call.body),
    signal,
    redirect: 'error',
  };
}

/** Sends the call and reads a 2xx answer's text, all within the time limit. */
async function exchange(options: AutomatosOptions, call: Call): Promise<Answer> {
  const now = options.now ?? Date.now;
  const startedAt = now();
  const elapsed = (): number => now() - startedAt;
  const signal = AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const send = options.fetch ?? fetch;
  const address = `${options.apiUrl.replace(/\/+$/, '')}${call.path}`;
  let response: Response;
  try {
    response = await send(address, requestOf(options, call, signal));
  } catch {
    throw new AutomatosError(failureOf(signal), null, elapsed());
  }
  if (!response.ok) {
    await discard(response);
    throw new AutomatosError('refused', response.status, elapsed());
  }
  try {
    return { status: response.status, text: await response.text() };
  } catch {
    throw new AutomatosError(failureOf(signal), response.status, elapsed());
  }
}

function jsonOf(answer: Answer): unknown {
  if (answer.text.length > ANSWER_MAX_CHARS) return undefined;
  try {
    return JSON.parse(answer.text) as unknown;
  } catch {
    return undefined; // not JSON: refused as unreadable by the caller
  }
}

async function recordConsent(options: AutomatosOptions, personId: PersonId): Promise<void> {
  const now = options.now ?? Date.now;
  const startedAt = now();
  const call: Call = {
    method: 'PUT',
    path: `${END_USERS_PATH}/${encodeURIComponent(personId)}`,
    body: { consent: true, retention_days: options.retentionDays },
  };
  const answer = await exchange(options, call);
  const parsed = ConsentAnswer.safeParse(jsonOf(answer));
  if (!parsed.success || parsed.data.end_user_id !== personId) {
    throw new AutomatosError('unreadable', answer.status, now() - startedAt);
  }
}

export function createAutomatos(options: AutomatosOptions): Automatos {
  const frozen = Object.freeze({ ...options });
  return Object.freeze({
    recordConsent: (personId: PersonId) => recordConsent(frozen, personId),
  });
}
