// What the pint sheet does once a press answers (outcome.ts): only a press that went opens Auto's
// thread; Auto still answering and a refusal keep the sheet open, each with its own words.

import { describe, expect, it } from 'vitest';

import { pintOutcome } from '../outcome';
import { PINT_COPY } from '../strings';

describe('the pint press’s outcome', () => {
  it('opens Auto’s thread only when the press went', () => {
    expect(pintOutcome({ kind: 'sent' })).toEqual({ kind: 'open' });
  });

  it('keeps the sheet open while Auto is still answering, with its own words', () => {
    expect(pintOutcome({ kind: 'busy' })).toEqual({ kind: 'stay', words: PINT_COPY.busy });
    expect(PINT_COPY.busy).toBe('Auto is still answering. Try again in a moment.');
  });

  it('keeps the sheet open on a refusal: nothing was sent', () => {
    expect(pintOutcome({ kind: 'refused', error: new Error('offline') })).toEqual({
      kind: 'stay',
      words: PINT_COPY.failed,
    });
  });

  it('keeps the sheet open on anything else', () => {
    expect(pintOutcome({ kind: 'screened', topic: 'crisis' }).kind).toBe('stay');
  });
});
