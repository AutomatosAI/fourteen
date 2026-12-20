// How the moves library is drawn (PRD-006), read from its source: the way in from Workouts, each
// move's credit where its picture and words are, nothing opened from wger's words, no AI caption, and
// a workout's move linked to its page.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { routes } from '../../navigation/routes';
import { LIBRARY_COPY } from '../strings';

const SRC = join(__dirname, '..', '..');
const ROOT = join(SRC, '..');
const source = (path: string): string => readFileSync(join(SRC, path), 'utf8');
const FILES = readdirSync(join(SRC, 'library')).filter((file) => /\.tsx?$/.test(file));

describe('the way in', () => {
  it('is a button on Workouts, and the two screens sit at their routes', () => {
    expect(routes.moves).toBe('/coaches/moves');
    expect(source('book/BookScreen.tsx')).toContain('onPress={() => router.push(routes.moves)}');
    const index = readFileSync(join(ROOT, 'app/(app)/(tabs)/coaches/moves/index.tsx'), 'utf8');
    const one = readFileSync(join(ROOT, 'app/(app)/(tabs)/coaches/moves/[id].tsx'), 'utf8');
    expect(index).toContain('<LibraryScreen />');
    expect(one).toContain('<LibraryMoveScreen id={id} />');
  });
});

describe('a move’s page', () => {
  it('shows its picture and steps as a workout’s move does, with their credit, and its words’ credit when it has no steps', () => {
    const screen = source('library/LibraryMoveScreen.tsx');
    expect(screen).toContain('<MoveHelpView help={move.help} />');
    expect(screen).toMatch(/move\.help\.steps === null \? \(\s*<MoveCredit kind="words"/);
  });

  it('credits wger under the list', () => {
    expect(source('library/LibraryScreen.tsx')).toContain('{LIBRARY_COPY.credit}');
    expect(LIBRARY_COPY.credit).toContain('wger.de');
  });
});

describe('the words from outside', () => {
  it('are text: nothing in src/library opens an address, draws markup or carries an AI caption', () => {
    for (const file of FILES) {
      expect(source(`library/${file}`), file).not.toMatch(
        /Linking|WebView|WebBrowser|openURL|dangerously|Markdown|\bhref\b|AiCaption|writtenByAi/,
      );
    }
  });

  it('are never logged', () => {
    for (const file of FILES) expect(source(`library/${file}`), file).not.toMatch(/logger\./);
  });
});

describe('a workout’s move', () => {
  it('has its name as a link to the library’s page when the library has it', () => {
    const row = source('book/MoveRow.tsx');
    expect(row).toContain('<MoveName name={move.name} library={help?.library ?? null} />');
    expect(row).toContain('onPress={() => router.push(libraryMovePath(library))}');
    expect(row).toContain('accessibilityRole="link"');
  });
});
