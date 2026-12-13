// Every failure of a call to Automatos is an AutomatosError of one kind:
// - timeout: no full answer within the call's time limit (for a stream: no frame in time);
// - network: fetch failed (no connection, a reset, a redirect, which is never followed);
// - refused: Automatos (or something in front of it) answered with a status that is not 2xx;
// - unreadable: a 2xx whose body is not what the route answers.
// Its message is fixed. It never holds the key, the address, a header or a word of the answer's
// body: a log line takes its kind, its status and its time only. A refusal with Retry-After (a
// 429: the product over its own limit in Automatos) keeps the wait, in whole seconds.

export type AutomatosFailure = 'timeout' | 'network' | 'refused' | 'unreadable';

const MESSAGES: Readonly<Record<AutomatosFailure, string>> = {
  timeout: 'Automatos did not answer in time.',
  network: 'Automatos could not be reached.',
  refused: 'Automatos refused the call.',
  unreadable: 'Automatos answered with something the server cannot read.',
};

export class AutomatosError extends Error {
  readonly kind: AutomatosFailure;
  /** The answer's HTTP status, or null when there was no answer. */
  readonly status: number | null;
  /** How long the call took, in milliseconds. */
  readonly ms: number;
  /** The wait a refusal asked for (Retry-After), or null. */
  readonly retryAfterSeconds: number | null;

  constructor(kind: AutomatosFailure, status: number | null, ms: number, retryAfterSeconds: number | null = null) {
    super(MESSAGES[kind]);
    this.name = 'AutomatosError';
    this.kind = kind;
    this.status = status;
    this.ms = ms;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** True for a refusal with this status. */
export function refusedWith(error: unknown, status: number): boolean {
  return error instanceof AutomatosError && error.kind === 'refused' && error.status === status;
}

/** True when Automatos said the product is over its own limit (429). */
export function isBusy(error: unknown): error is AutomatosError {
  return refusedWith(error, 429);
}
