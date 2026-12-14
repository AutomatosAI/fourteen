// The codes every route can answer (errors.ts KNOWN_CODES): a 409 erase_in_progress, from any route,
// is known by its code and worded as "Deleting your data", never as a generic conflict.

import { describe, expect, it } from 'vitest';

import {
  ApiError,
  errorFromResponse,
  isEraseInProgress,
  KNOWN_CODES,
  userMessage,
} from '../errors';
import { API_ERROR_COPY, KNOWN_CODE_COPY } from '../strings';

const envelope = (code: string) =>
  JSON.stringify({ error: { code, message: 'for the log', requestId: 'r-1' } });

describe('erase_in_progress', () => {
  it('is a known code', () => {
    expect(KNOWN_CODES.eraseInProgress).toBe('erase_in_progress');
  });

  it('is read from the server’s envelope on any route', () => {
    const error = errorFromResponse(409, envelope('erase_in_progress'));
    expect(error).toMatchObject({ kind: 'conflict', code: 'erase_in_progress' });
    expect(isEraseInProgress(error)).toBe(true);
  });

  it('is told apart from any other conflict, and from anything that is not an ApiError', () => {
    expect(isEraseInProgress(errorFromResponse(409, envelope('name_taken')))).toBe(false);
    expect(isEraseInProgress(new Error('erase_in_progress'))).toBe(false);
    expect(isEraseInProgress(null)).toBe(false);
  });

  it('has words of its own', () => {
    const error = new ApiError('conflict', { status: 409, code: 'erase_in_progress' });
    expect(userMessage(error)).toBe(KNOWN_CODE_COPY.eraseInProgress);
    expect(userMessage(new ApiError('conflict', { status: 409 }))).toBe(API_ERROR_COPY.conflict);
  });
});
