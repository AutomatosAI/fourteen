// What a refused private turn says (refusals.ts): the coach still answering keeps the text and
// offers no Try again, the day's most says when, Automatos busy or down is the fixed sentence with
// Try again, and anything else the taxonomy's words with Try again.

import { describe, expect, it } from 'vitest';

import { ApiError, userMessage } from '../../api/errors';
import { refusalOf } from '../refusals';
import { THREAD_COPY } from '../strings';

describe('a refused turn', () => {
  it('names the coach still answering, with no Try again', () => {
    const error = new ApiError('conflict', {
      status: 409,
      code: 'turn_in_progress',
      serverMessage: 'x',
    });
    expect(refusalOf(error, 'Trainer')).toEqual({
      words: THREAD_COPY.stillAnswering('Trainer'),
      tryAgain: false,
    });
  });

  it('says the fixed sentence for Automatos busy or down, with Try again', () => {
    for (const [status, code] of [
      [503, 'automatos_busy'],
      [502, 'automatos_unavailable'],
    ] as const) {
      const error = new ApiError('server', { status, code });
      expect(refusalOf(error, 'Auto')).toEqual({
        words: THREAD_COPY.couldNotReply,
        tryAgain: true,
      });
    }
  });

  it('says when the day’s most lifts, from Retry-After, with no Try again', () => {
    const now = 1_000_000;
    const error = new ApiError('limit', {
      status: 429,
      code: 'limit_reached',
      retryAt: now + 30 * 60_000,
    });
    const refusal = refusalOf(error, 'Auto', now);
    expect(refusal).toEqual({ words: userMessage(error, now), tryAgain: false });
    expect(refusal.words).toMatch(/30/);
  });

  it('answers anything else in the taxonomy’s words, with Try again', () => {
    expect(refusalOf(new ApiError('network'), 'Chef')).toEqual({
      words: userMessage(new ApiError('network')),
      tryAgain: true,
    });
    expect(refusalOf(new Error('boom'), 'Chef').tryAgain).toBe(true);
  });
});
