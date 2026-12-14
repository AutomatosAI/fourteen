// What a refused turn says (docs/api.md, Limits for coach turns): the coach still answering (409
// turn_in_progress: the text stays in the box), the most for today (429 limit_reached: when to try
// again, from Retry-After), and Automatos busy or down (503 automatos_busy, 502
// automatos_unavailable: the one fixed sentence and Try again). Anything else is the taxonomy's own
// words (src/api/errors.ts). Pure.

import { isApiError, userMessage } from '../api/errors';
import { THREAD_COPY } from './strings';

export type Refusal = Readonly<{ words: string; tryAgain: boolean }>;

const BUSY_CODES: ReadonlySet<string> = new Set(['automatos_busy', 'automatos_unavailable']);

export function refusalOf(error: unknown, coachName: string, now?: number): Refusal {
  if (isApiError(error) && error.code === 'turn_in_progress') {
    return { words: THREAD_COPY.stillAnswering(coachName), tryAgain: false };
  }
  if (isApiError(error) && error.code !== undefined && BUSY_CODES.has(error.code)) {
    return { words: THREAD_COPY.couldNotReply, tryAgain: true };
  }
  if (isApiError(error) && error.kind === 'limit') {
    return { words: userMessage(error, now), tryAgain: false };
  }
  return { words: userMessage(error, now), tryAgain: true };
}
