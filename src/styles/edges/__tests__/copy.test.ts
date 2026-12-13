// Lost's copy (D-NO-SIGNUP, D8): free of a pointer to making an account and of plans, credits and
// prices, and it names no assistant (the app has no chat yet).

import { describe, expect, it } from 'vitest';

import { EDGE_COPY } from '../../strings';

const SIGN_UP = /sign[ -]?up|create (an|one|your) account|no account|register|join now/i;
const BILLING = /plan\b|plans|credit|pric|upgrade|subscri|billing|trial|\$|£|€/i;
const STRINGS = Object.values(EDGE_COPY.lost);

describe("Lost's copy", () => {
  it('has a title, a message and a way out', () => {
    expect(EDGE_COPY.lost.title.length).toBeGreaterThan(0);
    expect(EDGE_COPY.lost.message.length).toBeGreaterThan(0);
    expect(EDGE_COPY.lost.back).toBe('Back to Today');
  });

  it.each(STRINGS)('"%s" points at no account and nothing commercial', (text) => {
    expect(text).not.toMatch(SIGN_UP);
    expect(text).not.toMatch(BILLING);
    expect(text).not.toMatch(/\bAuto\b/);
  });
});
