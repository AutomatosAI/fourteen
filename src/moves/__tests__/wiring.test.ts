// How the screens draw a move's picture and steps (PRD-004 US-414), read from their source: whole,
// with the credit under it, nothing over it, nothing opened from its words, and last in the player so
// nothing above it moves.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LICENCES_COPY } from '../../about/strings';
import { MOVES_COPY } from '../strings';

const SRC = join(__dirname, '..', '..');
const source = (path: string): string => readFileSync(join(SRC, path), 'utf8');
const FILES = readdirSync(join(SRC, 'moves')).filter((file) => /\.tsx?$/.test(file));

describe('the picture', () => {
  it('is drawn whole, in the room its shape was given', () => {
    const image = source('moves/MoveImage.tsx');
    expect(image).toContain('resizeMode="contain"');
    expect(image).not.toMatch(/cover|stretch|ImageBackground|tintColor|overlay/);
    expect(image.match(/style=\{\[box,/g)).toHaveLength(2);
    expect(image).toContain('accessibilityLabel={MOVES_COPY.pictureLabel(move)}');
  });

  it('and the steps each have their credit right under them', () => {
    const view = source('moves/MoveHelpView.tsx');
    expect(view).toMatch(/<MoveImage [^>]*\/>\s*<MoveCredit kind="picture"/);
    expect(view).toMatch(/<Steps [^>]*\/>\s*<MoveCredit kind="steps"/);
  });
});

describe('the words from outside', () => {
  it('are text: nothing in src/moves opens an address or draws markup', () => {
    for (const file of FILES) {
      expect(source(`moves/${file}`), file).not.toMatch(
        /Linking|WebView|WebBrowser|openURL|dangerously|Markdown|\bhref\b/,
      );
    }
  });

  it('are never logged', () => {
    for (const file of FILES) {
      const calls = source(`moves/${file}`).match(/logger\.\w+\([^;]*;/g) ?? [];
      for (const call of calls) {
        const said = call.replace('error.name', '');
        expect(said, file).not.toMatch(/\b(?:id|move|names?|uri)\b/);
      }
    }
  });

  it('name the maker and the licence', () => {
    expect(MOVES_COPY.pictureCredit('A Drawer', 'CC-BY-SA 3')).toBe(
      'Picture: A Drawer, CC-BY-SA 3',
    );
    expect(MOVES_COPY.stepsCredit('A Writer', 'CC0')).toBe('Steps: A Writer, CC0');
  });
});

describe('where they are', () => {
  it('last on a move in the player, and never on a rest', () => {
    const step = source('workouts/PlayerStep.tsx');
    expect(step.match(/<MoveHelpView /g)).toHaveLength(1);
    expect(step).toMatch(/<MoveHelpView help=\{help\} \/>\s*<\/Card>\s*\)\}\s*<\/View>\s*\);\s*\}/);
    expect(source('workouts/PlayerScreen.tsx')).toContain("step.kind === 'rest' ? null : helpFor(");
  });

  it('behind the square beside a move on a workout’s page, whose room is always kept', () => {
    const row = source('book/MoveRow.tsx');
    expect(row).toContain('{how !== null && open ? <MoveHelpView help={how} /> : null}');
    expect(row).toMatch(/<MoveThumb\s/);
    const thumb = source('moves/MoveThumb.tsx');
    expect(thumb).toContain('box: { width: THUMB, minHeight: THUMB');
    // the number's square and the key are the one box
    expect(thumb).toContain('style={[box, { backgroundColor: colours.muted }]}');
    expect(thumb).toMatch(/face=\{\(pressed\) => \[\s*box,/);
    expect(thumb).toContain('export const THUMB = 56;');
  });

  it('named in Settings → About → Licences, with wger and the five licences', () => {
    expect(source('about/LicencesScreen.tsx')).toContain('title={LICENCES_COPY.moves}');
    for (const words of ['wger.de', 'CC BY-SA 3.0', 'CC BY-SA 4.0', 'CC BY 4.0', 'CC0', 'ODbL']) {
      expect(LICENCES_COPY.movesText).toContain(words);
    }
  });
});
