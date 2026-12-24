// Turning with a title above both columns: it scrolls away with the one scroll and stays put above
// the two, so its height is taken off on the way to columns and put back on the way to one.

import { describe, expect, it } from 'vitest';

import { toColumns, toStack } from '../columns';

const HEAD = 120;
const FIRST = 900;

describe('a place with a title above both columns', () => {
  it('leaves both at their tops while only the title has scrolled by', () => {
    expect(toColumns(80, FIRST, HEAD)).toEqual({ first: 0, second: 0 });
    expect(toStack({ first: 0, second: 0 }, FIRST, HEAD)).toBe(0);
  });

  it('keeps the first column’s place', () => {
    expect(toColumns(HEAD + 300, FIRST, HEAD)).toEqual({ first: 300, second: 0 });
    expect(toStack({ first: 300, second: 0 }, FIRST, HEAD)).toBe(HEAD + 300);
  });

  it('finds the place past the first column in the second', () => {
    expect(toColumns(HEAD + FIRST + 40, FIRST, HEAD)).toEqual({ first: 0, second: 40 });
    expect(toStack({ first: 0, second: 40 }, FIRST, HEAD)).toBe(HEAD + FIRST + 40);
  });
});
