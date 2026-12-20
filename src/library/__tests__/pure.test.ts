// The library's paths and its list's lines (paths.ts, list.ts).

import { describe, expect, it } from 'vitest';

import { isNarrowed, movesOf, summaryOf } from '../list';
import { libraryMoveParam, libraryMovePath } from '../paths';
import { summary } from './fixtures';

describe('a move’s path', () => {
  it('is its number under the library, and read back as one', () => {
    expect(libraryMovePath(3)).toBe('/coaches/moves/3');
    expect(libraryMoveParam({ id: '3' })).toBe(3);
  });

  it.each([undefined, '', '0', '03', '-3', '3.0', 'x', '2147483648', ['3']])(
    'reads %s as no move',
    (id) => {
      expect(libraryMoveParam({ id })).toBeNull();
    },
  );
});

describe('the list', () => {
  it('shows each move once, in the order of the pages', () => {
    const pages = [
      { moves: [summary({ id: 1 }), summary({ id: 2 })], next: 2 },
      { moves: [summary({ id: 2 }), summary({ id: 3 })], next: null },
    ];
    expect(movesOf(pages).map((move) => move.id)).toEqual([1, 2, 3]);
    expect(movesOf(undefined)).toEqual([]);
  });

  it('says under each its muscles, its kit and whether it has a picture, leaving out what it has not', () => {
    expect(summaryOf(summary({ muscles: ['Quads', 'Glutes'] }))).toBe(
      'Quads, Glutes · Kettlebell · Picture',
    );
    expect(summaryOf(summary({ muscles: [], kit: [], picture: false }))).toBe('');
  });

  it('is narrowed by words, a muscle or a kit, and not by spaces alone', () => {
    expect(isNarrowed({ search: '  ', muscle: null, kit: null })).toBe(false);
    expect(isNarrowed({ search: 'row', muscle: null, kit: null })).toBe(true);
    expect(isNarrowed({ search: '', muscle: 'Quads', kit: null })).toBe(true);
    expect(isNarrowed({ search: '', muscle: null, kit: 'Bench' })).toBe(true);
  });
});
