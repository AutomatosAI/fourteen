// How the library is drawn (PRD-007), read from its source (vitest runs no React Native renderer): on
// Workouts and on Recipes after the person's own, the AI caption over what a coach wrote, the foods'
// credit under the figures, an item's page read from the library by its id, and its report.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const BOOK = join(__dirname, '..', '..');
const source = (path: string): string => readFileSync(join(BOOK, path), 'utf8');

describe('Workouts and Recipes', () => {
  const screen = source('BookScreen.tsx');

  it('end with the library, after the person’s own and the group’s', () => {
    expect(screen).toMatch(
      /<OutOfDate \/>\s*<Lists kind=\{kind\} \/>\s*<BookLibrarySection kind=\{kind\} \/>\s*<\/View>/,
    );
  });

  it('say once that the lists are out of date, whichever of the two reads failed', () => {
    expect(screen).toContain('if (!book.isRefetchError && !library.isRefetchError) return null;');
    expect(screen.match(/<OutOfDateNote/g)).toHaveLength(1);
  });

  it('have no recipe or workout in the app: the server’s library is the one place', () => {
    expect(existsSync(join(BOOK, 'starters'))).toBe(false);
  });
});

describe('the section', () => {
  const section = source('library/BookLibrarySection.tsx');

  it('has the coach’s AI caption over the list of its kind', () => {
    expect(section).toContain('{BOOK_COPY.writtenByAi(COACH_NAME[coach])}');
    expect(section).toContain('<WrittenBy coach="chef" />');
    expect(section).toContain('<WrittenBy coach="trainer" />');
  });

  it('shows the figures and their credit with the switch, and neither without it', () => {
    expect(section).toContain('const figures = useShowFigures();');
    expect(section).toContain('recipeShelves(rows, course, figures)');
    expect(section).toContain(
      '{figures ? <SectionNote>{FIGURES_COPY.underList}</SectionNote> : null}',
    );
  });

  it('opens a row’s page, and offers Try again in its own place when the list did not load', () => {
    expect(section).toContain('onPress={() => router.push(itemPath(row.id))}');
    expect(section).toContain('<NotRead onRetry={() => void library.refetch()} />');
  });
});

describe('an item’s page', () => {
  it('is read from the library for one of its ids, and from the book for any other', () => {
    expect(source('ItemScreen.tsx')).toContain(
      'return id !== null && isLibraryId(id) ? <FromLibrary id={id} /> : <FromBook id={id} />;',
    );
  });

  it('reports a library item as the library’s, and keeps it with who wrote it', () => {
    const actions = source('ItemActions.tsx');
    expect(actions).toContain(
      "target={{ kind: found.kind === 'library' ? 'library' : 'book', itemId: id }}",
    );
    expect(actions).toContain('{ content, by },');
  });
});
