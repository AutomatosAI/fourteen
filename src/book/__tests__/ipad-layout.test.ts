// Workouts and Recipes on an iPad (PRD-009 US-906): the list beside the page when wide, each on its
// own screen otherwise; a link to one page opens the same two.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { itemIdOf, itemPath } from '../item-path';
import type { BookLibrary } from '../library/schemas';
import { firstItemId, kindOfItem } from '../place';
import type { Book } from '../schemas';

const item = (id: string, kind: 'workout' | 'recipe') => ({ id, content: { kind } });
const book = {
  mine: [item('m-recipe', 'recipe')],
  group: [item('g-workout', 'workout')],
} as unknown as Book;
const library = {
  workouts: [{ id: 'l-workout' }],
  recipes: [{ id: 'l-recipe' }],
} as unknown as BookLibrary;
const empty = { mine: [], group: [] } as unknown as Book;

const read = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');

describe('what stands beside the list before anything is picked', () => {
  it('is the person’s own first, then the group’s, then the library’s', () => {
    expect(firstItemId('recipe', book, library)).toBe('m-recipe');
    expect(firstItemId('workout', book, library)).toBe('g-workout');
    expect(firstItemId('workout', empty, library)).toBe('l-workout');
  });

  it('is nothing while the book is not read, or there is nothing at all', () => {
    expect(firstItemId('recipe', undefined, library)).toBeNull();
    expect(firstItemId('recipe', empty, undefined)).toBeNull();
  });
});

describe('the list a linked page stands beside', () => {
  it('is the one its item is in', () => {
    expect(kindOfItem('m-recipe', book, library)).toBe('recipe');
    expect(kindOfItem('l-workout', book, library)).toBe('workout');
    expect(kindOfItem('l-recipe', undefined, library)).toBe('recipe');
    expect(kindOfItem('gone', book, library)).toBeNull();
  });
});

describe('a row’s path and its item', () => {
  it('reads back the id a path names, and nothing from any other path', () => {
    expect(itemIdOf(itemPath('abc 1/2'))).toBe('abc 1/2');
    expect(itemIdOf('/coaches/moves/3')).toBeNull();
    expect(itemIdOf(itemPath(''))).toBeNull();
  });
});

describe('the frame', () => {
  it('holds Workouts, Recipes and a page, one tree at every width', () => {
    expect(read('BookPlace.tsx')).toContain('<ListAndItem<string>');
    expect(read('routes-screens.tsx')).toContain('<BookPlace kind="workout" />');
    expect(read('routes-screens.tsx')).toContain('<BookPlace key={id} id={id} />');
  });

  it('opens the list’s rows beside it through the list’s router, and marks the one shown', () => {
    for (const file of ['BookScreen.tsx', 'library/BookLibrarySection.tsx']) {
      expect(read(file), file).toContain('useListRouter()');
      expect(read(file), file).toContain('current={router.marks(itemPath(');
    }
  });

  it('gives a page no header of its own beside its list', () => {
    expect(read('ItemScreen.tsx')).toContain('{header === null ? null : (');
    expect(read('ItemScreen.tsx')).toContain('usePaneClose(');
  });
});
