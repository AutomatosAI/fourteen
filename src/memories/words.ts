// The words What Auto knows draws from the server's answers: a memory's date on the phone's clock
// ("9 January"), and what a failed forget says (docs/api.md: 409 forget_in_progress while one runs;
// 502 automatos_unavailable when some are left, and the same call finishes them). Pure.

import { isApiError } from '../api/errors';
import { dayAndMonth } from '../lib/calendar';
import { localDateOf } from '../lib/local-day';
import { MEMORIES_COPY } from './strings';

/** "9 January", on the phone's clock; '' for a time that cannot be read. */
export function memoryDate(createdAt: string): string {
  const moment = new Date(createdAt);
  return Number.isNaN(moment.getTime()) ? '' : dayAndMonth(localDateOf(moment));
}

export type ForgetAllFailure = Readonly<{ words: string; tryAgain: boolean }>;

/** A "Forget all" that failed: one already running, or some left (the same call finishes them). */
export function forgetAllFailure(error: unknown): ForgetAllFailure {
  if (isApiError(error) && error.code === 'forget_in_progress') {
    return { words: MEMORIES_COPY.busy, tryAgain: false };
  }
  return { words: MEMORIES_COPY.someLeft, tryAgain: true };
}
