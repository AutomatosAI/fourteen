// A row with a square at large text on a narrow phone (PRD-009): the square goes above the words
// before they are left too little room to be read.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { rowStacks } from '../layout';

/** iOS's text sizes as React Native reports them: the usual, the largest, and the accessibility ones. */
const USUAL = [0.82, 0.88, 0.94, 1, 1.12, 1.23, 1.35];
const LARGEST = [1.79, 2.14, 2.64, 3.12, 3.57];

describe('a row with a square', () => {
  it('has it beside the words at the usual sizes, on the narrowest phone too', () => {
    for (const fontScale of USUAL) {
      for (const width of [320, 390, 430]) expect(rowStacks(width, fontScale)).toBe(false);
    }
  });

  it('has it above them at the largest sizes on a narrow phone', () => {
    for (const fontScale of LARGEST) expect(rowStacks(320, fontScale)).toBe(true);
    expect(rowStacks(430, 3.12)).toBe(true);
  });

  it('is drawn so', () => {
    const row = readFileSync(join(__dirname, '..', 'PictureRow.tsx'), 'utf8');
    expect(row).toContain('rowStacks(width, fontScale)');
    expect(row).toContain('stacked ? styles.above : styles.beside');
  });
});
