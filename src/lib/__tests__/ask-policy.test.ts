// The ask policy (app standard 7.3): "Not now" holds the ask back a week, a second "Not now" leaves
// it to Settings, and once the system's prompt was shown the app never offers its own ask again.

import { describe, expect, it } from 'vitest';

import {
  ASK_COOLDOWN_MS,
  ASK_MOST_DECLINES,
  AskMemorySchema,
  NEVER_ASKED,
  offerAsk,
  withAsked,
  withDecline,
} from '../ask-policy';

const NOW = Date.UTC(2027, 0, 17, 20, 0);

describe('the ask policy', () => {
  it('offers an ask never made', () => {
    expect(offerAsk(NEVER_ASKED, NOW)).toBe(true);
  });

  it('"Not now" holds it back for a week, to the millisecond', () => {
    const once = withDecline(NEVER_ASKED, NOW);
    expect(once).toEqual({ declines: 1, lastDeclinedAt: NOW, asked: false });
    expect(offerAsk(once, NOW + ASK_COOLDOWN_MS - 1)).toBe(false);
    expect(offerAsk(once, NOW + ASK_COOLDOWN_MS)).toBe(true);
  });

  it('a decline dated ahead of the clock holds it back too', () => {
    expect(offerAsk(withDecline(NEVER_ASKED, NOW + 1000), NOW)).toBe(false);
  });

  it('after the second "Not now" only Settings offers it', () => {
    const twice = withDecline(withDecline(NEVER_ASKED, NOW), NOW + ASK_COOLDOWN_MS);
    expect(twice.declines).toBe(ASK_MOST_DECLINES);
    expect(offerAsk(twice, NOW + 100 * ASK_COOLDOWN_MS)).toBe(false);
  });

  it('once the system prompt was shown the app never asks by itself again', () => {
    expect(offerAsk(withAsked(NEVER_ASKED), NOW)).toBe(false);
  });

  it('never changes the memory it was given', () => {
    const memory = { ...NEVER_ASKED };
    withDecline(memory, NOW);
    withAsked(memory);
    expect(memory).toEqual(NEVER_ASKED);
  });

  it('reads only a memory it understands', () => {
    expect(AskMemorySchema.safeParse(NEVER_ASKED).success).toBe(true);
    expect(
      AskMemorySchema.safeParse({ declines: -1, lastDeclinedAt: null, asked: false }).success,
    ).toBe(false);
  });
});
