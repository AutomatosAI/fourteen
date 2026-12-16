// The way-out card's phrase lists (phrases.ts, PRD-003 US-306): every case beside a list trips or
// passes as it says.

import { describe, expect, it } from 'vitest';

import slipCases from '../lists/slip.cases.json';
import wantsOutCases from '../lists/wants-out.cases.json';
import { toldASlip, wantsOut } from '../phrases';

describe.each([
  ['wants out of the group', wantsOut, wantsOutCases],
  ['tells of a slip', toldASlip, slipCases],
] as const)('the person %s', (_name, check, cases) => {
  it.each(cases.trip)('trips on %j', (text) => {
    expect(check(text)).toBe(true);
  });

  it.each(cases.pass)('lets %j through', (text) => {
    expect(check(text)).toBe(false);
  });
});

describe('a slip cleared by the words after it', () => {
  it('clears only that occurrence', () => {
    expect(toldASlip('I had a drink of water, then I had a drink')).toBe(true);
  });
});
