// Whether Today asks about drink (pint-shown.ts): the pint button and the next morning's follow-up
// are for a person doing dry days only.

import { describe, expect, it } from 'vitest';

import { showsFollowUp, showsPintButton } from '../pint-shown';
import { today } from './fixtures';

const PRESSED = { followUp: { pressedAt: '2027-01-16T21:00:00.000Z' } };

describe('the pint button on Today', () => {
  it('shows for a person doing dry days', () => {
    expect(showsPintButton(today())).toBe(true);
  });

  it('does not show for a person who turned dry days off', () => {
    expect(showsPintButton(today({ dry: { doing: false } }))).toBe(false);
  });
});

describe('the next morning’s follow-up', () => {
  it('shows when waiting, for a person doing dry days', () => {
    expect(showsFollowUp(today({ pint: PRESSED }))).toBe(true);
  });

  it('does not show when nothing is waiting', () => {
    expect(showsFollowUp(today({ pint: { followUp: null } }))).toBe(false);
  });

  it('does not show for a person who turned dry days off, even when waiting', () => {
    expect(showsFollowUp(today({ dry: { doing: false }, pint: PRESSED }))).toBe(false);
  });
});
