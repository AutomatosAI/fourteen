// How Today draws the server's week and bars (C-08): seven columns Monday to Sunday (a short first
// week drawn with its days missing), the grid's words, the bars' lit segments, the trained count
// read off the list, and the dot numerals.

import { describe, expect, it } from 'vitest';

import { columnsOf, dotsOf, GLYPH_COLUMNS, GLYPH_ROWS } from '../dot-numerals';
import { litSegments, trainedCount, weekColumns, weekGridLabel, BAR_SEGMENTS } from '../week-view';
import { today } from './fixtures';

describe('the week’s columns', () => {
  it('are Monday to Sunday, each with the server’s day', () => {
    const columns = weekColumns(today().week!);
    expect(columns.map((column) => column.letter)).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
    expect(columns[3]).toEqual({ date: '2027-01-14', letter: 'T', dry: 'drink', session: false });
    expect(columns[6]).toMatchObject({ date: '2027-01-17', dry: 'open', session: false });
  });

  it('draw the season’s short first week with the days before it empty', () => {
    const first = today({
      week: {
        number: 1,
        startsOn: '2027-01-01',
        endsOn: '2027-01-03',
        score: 4,
        outOf: 8,
        sessions: { done: 1, target: 2, met: false },
        days: [
          { date: '2027-01-01', dry: 'dry', session: true, source: 'manual' },
          { date: '2027-01-02', dry: 'dry', session: false, source: null },
          { date: '2027-01-03', dry: 'to_come', session: false, source: null },
        ],
      },
    });
    const columns = weekColumns(first.week!);
    expect(columns.map((column) => column.date)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
    expect(
      columns.slice(0, 4).every((column) => column.dry === null && column.session === null),
    ).toBe(true);
  });

  it('say every day in words, and no dry word for a person not doing them', () => {
    const columns = weekColumns(today().week!);
    expect(weekGridLabel(columns, true)).toBe(
      'This week by day: dry days and session days. Monday: dry, session. Tuesday: dry. ' +
        'Wednesday: dry, session. Thursday: had a drink. Friday: dry. Saturday: dry, session. ' +
        'Sunday: not answered yet.',
    );
    expect(weekGridLabel(columns, false)).toBe(
      'This week by day: dry days and session days. Monday: session. Tuesday. ' +
        'Wednesday: session. Thursday. Friday. Saturday: session. Sunday.',
    );
  });
});

describe('the target bars', () => {
  it('light segments in proportion, all only once the target is met', () => {
    expect(litSegments({ done: 41, target: 65 })).toBe(16);
    expect(litSegments({ done: 77, target: 155 })).toBe(12);
    expect(litSegments({ done: 64, target: 65 })).toBe(BAR_SEGMENTS - 1);
    expect(litSegments({ done: 65, target: 65 })).toBe(BAR_SEGMENTS);
    expect(litSegments({ done: 70, target: 65 })).toBe(BAR_SEGMENTS);
    expect(litSegments({ done: 0, target: 65 })).toBe(0);
    expect(litSegments({ done: 3, target: 0 })).toBe(0);
  });

  it('count who trained by the server’s ticks, nothing else', () => {
    expect(trainedCount(today().group.trainedToday)).toBe(3);
    expect(trainedCount([])).toBe(0);
  });
});

describe('the dot numerals', () => {
  it('draw each digit as 5 × 7 dots, a blank column between digits', () => {
    expect(dotsOf(7)).toHaveLength(GLYPH_COLUMNS * GLYPH_ROWS);
    expect(columnsOf(7)).toBe(5);
    expect(columnsOf(10)).toBe(11);
    expect(dotsOf(10)).toHaveLength(2 * GLYPH_COLUMNS * GLYPH_ROWS);
  });

  it('light the dots the frame lights for 10', () => {
    const lit = dotsOf(10)
      .filter((dot) => dot.lit)
      .map((dot) => `${dot.column},${dot.row}`);
    expect(lit).toContain('2,0');
    expect(lit).toContain('1,1');
    expect(lit).toContain('7,0');
    expect(lit).toContain('6,1');
    expect(lit).not.toContain('0,0');
  });

  it('draw 0 for a number that is not a whole number of 0 or more', () => {
    expect(dotsOf(-3)).toEqual(dotsOf(0));
    expect(dotsOf(2.5)).toEqual(dotsOf(0));
    expect(columnsOf(-1)).toBe(5);
  });
});
