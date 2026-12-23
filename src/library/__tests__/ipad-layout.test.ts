// The moves library on an iPad (PRD-009 US-906): the list beside a move's page when wide, each on
// its own screen otherwise; the search typed stays through a turn.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { libraryMoveOf, libraryMovePath } from '../paths';

const read = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');

describe('a move’s path and its id', () => {
  it('reads back the id a path names, and nothing from any other path', () => {
    expect(libraryMoveOf(libraryMovePath(42))).toBe(42);
    expect(libraryMoveOf('/coaches/book/42')).toBeNull();
    expect(libraryMoveOf('/coaches/moves/x')).toBeNull();
  });
});

describe('the frame', () => {
  it('holds the list and a move’s page', () => {
    const routes = read('LibraryRoutes.tsx');
    expect(routes).toContain('<ListAndItem<number>');
    expect(routes).toContain('list={(onFirst) => <LibraryList onFirst={onFirst} />}');
    expect(routes).toContain('item={(shown) => <MovePane id={shown} />}');
  });

  it('keeps the search in the list, which stays mounted', () => {
    expect(read('LibraryScreen.tsx')).toContain("useState('')");
    expect(read('LibraryScreen.tsx')).toContain('current={router.marks(libraryMovePath(move.id))}');
  });
});
