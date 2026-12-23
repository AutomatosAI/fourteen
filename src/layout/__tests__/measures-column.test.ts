// How wide a column of words or a form is drawn, for what has to measure itself in points (a
// picture's box, a row of picks), at the widths the iPad standard checks (T11).

import { describe, expect, it } from 'vitest';

import { FORM_MOST, READING_MOST, columnWidth } from '../measures';
import { widthClass } from '../width';

const RAIL_ROOM = 88;
const column = (windowWidth: number, content: 'reading' | 'form') => {
  const size = widthClass(windowWidth);
  return columnWidth(windowWidth, size, size === 'compact' ? 0 : RAIL_ROOM, content);
};

describe('the width of a column of words or a form', () => {
  it('is the window’s own width on a phone, as before', () => {
    for (const width of [320, 375]) {
      expect(column(width, 'reading')).toBe(width);
      expect(column(width, 'form')).toBe(width);
    }
  });

  it('stops at the form’s and the text’s widest from medium up (T5, T6)', () => {
    for (const width of [744, 834, 1024, 1366]) {
      expect(column(width, 'form')).toBe(FORM_MOST);
      expect(column(width, 'reading')).toBe(Math.min(READING_MOST, width - RAIL_ROOM));
    }
  });

  it('is never wider than the room beside the rail', () => {
    expect(columnWidth(600, 'medium', 168, 'form')).toBe(432);
  });
});
