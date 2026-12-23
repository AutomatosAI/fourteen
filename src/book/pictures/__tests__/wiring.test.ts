// How the screens draw the pictures (PRD-009 US-901, US-902), read from their source (vitest runs no
// React Native renderer): the room kept, whole and untinted, asked for near the screen, and the
// credit and the AI line where they belong.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { FOURTEEN_RADII, FOURTEEN_SPACING } from '../../../styles/tokens/fourteen';

const SRC = join(__dirname, '..', '..', '..');
const source = (path: string): string => readFileSync(join(SRC, path), 'utf8');
const FILES = readdirSync(join(SRC, 'book', 'pictures')).filter((file) => /\.tsx?$/.test(file));
const DRAWN = [
  'book/pictures/RowPicture.tsx',
  'book/pictures/RecipeHero.tsx',
  'moves/MoveThumb.tsx',
];

describe('every picture', () => {
  it('is drawn whole: never cropped, tinted or drawn over', () => {
    for (const file of DRAWN) {
      const code = source(file);
      const images = code.match(/<Image\b/g)?.length ?? 0;
      expect(images, file).toBeGreaterThan(0);
      expect(code.match(/resizeMode="contain"/g), file).toHaveLength(images);
      expect(code, file).not.toMatch(/resizeMode="(cover|stretch)"|tintColor|ImageBackground/);
    }
  });

  it('a move’s lies on the light ground', () => {
    for (const file of ['book/pictures/RowPicture.tsx', 'moves/MoveThumb.tsx']) {
      expect(source(file), file).toContain('paperOf(tokens)');
    }
  });

  it('keeps its corners inside a rounded square', () => {
    // a square picture inset by p in a corner of radius r is whole while p >= r(1 - 1/√2)
    expect(FOURTEEN_SPACING.space1).toBeGreaterThanOrEqual(
      FOURTEEN_RADII.segment * (1 - Math.SQRT1_2),
    );
    expect(source('book/pictures/RowPicture.tsx')).toContain('borderRadius: radii.segment');
    expect(source('moves/MoveThumb.tsx')).toContain('borderRadius: radii.segment');
    for (const file of ['book/pictures/RowPicture.tsx', 'moves/MoveThumb.tsx']) {
      expect(source(file), file).toContain('padding: spacing.space1');
    }
  });

  it('is asked for through the one near-the-screen loader', () => {
    for (const file of DRAWN) expect(source(file), file).toContain('<LazyPicture');
    const lazy = source('moves/LazyPicture.tsx');
    expect(lazy).toContain('source.cache.held(id) !== undefined');
    expect(lazy).toContain('collapsable={false}');
  });

  it('looks for its place only while its screen is the one on view', () => {
    const lazy = source('moves/LazyPicture.tsx');
    expect(lazy).toMatch(/useFocusEffect\(\s*useCallback\(/);
    expect(lazy).not.toContain('useEffect(');
  });

  it('is never put in the query cache or the store', () => {
    const files = [...FILES.map((file) => `book/pictures/${file}`), 'moves/LazyPicture.tsx'];
    for (const file of files) {
      expect(source(file), file).not.toMatch(/useQuery|queryClient|appStorage|storage\//);
    }
  });
});

describe('the room', () => {
  it('a row’s is one size, whatever is in it', () => {
    const row = source('book/pictures/RowPicture.tsx');
    expect(row).toContain('export const ROW_PICTURE = 56;');
    expect(row).toContain('box: { width: ROW_PICTURE, height: ROW_PICTURE }');
    expect(row).toContain('style={[styles.box, styles.clip, { borderRadius: radii.segment }]}');
  });

  it('a workout’s holds its kit’s icon until its picture is there, and if it never is', () => {
    const row = source('book/pictures/RowPicture.tsx');
    expect(row).toMatch(/uri === null \? \(\s*<KitIcon kit=\{kit\} \/>/);
  });

  it('a page’s has the picture’s shape, or the plate’s, and keeps the caption’s line', () => {
    const hero = source('book/pictures/RecipeHero.tsx');
    expect(hero).toContain('shape={picture.width / picture.height}');
    expect(hero).toContain('<Room shape={PLATE_SHAPE} uri={null}');
    expect(hero).toContain('style={uri === null ? styles.unseen : null}');
    expect(hero).toContain('{BOOK_COPY.pictureByAi}');
    expect(hero).toContain('accessibilityLabel={alt}');
  });
});

describe('where they are', () => {
  it('across the top of a recipe’s page, above its title, and not from a server before them', () => {
    const screen = source('book/ItemScreen.tsx');
    expect(screen).toContain("content.kind === 'recipe' && found.item.picture !== undefined");
    expect(screen.indexOf('<RecipeHero')).toBeLessThan(screen.indexOf('{content.title}'));
  });

  it('across a night’s dinner, the person’s and the group’s, the plate any recipe has', () => {
    for (const file of ['dinners/DinnerScreen.tsx', 'group-dinners/GroupNight.tsx']) {
      const screen = source(file);
      expect(screen, file).toContain('<RecipeHero picture={null} />');
      expect(screen.indexOf('<RecipeHero'), file).toBeLessThan(screen.indexOf('{recipe.title}'));
    }
  });

  it('on every list’s rows, with the line under each list', () => {
    for (const file of ['book/BookScreen.tsx', 'book/library/BookLibrarySection.tsx']) {
      const code = source(file);
      expect(code, file).toContain('<PictureRow');
      expect(code, file).toContain('{note === null ? null : <SectionNote>{note}</SectionNote>}');
    }
  });

  it('beside every move, a tap on it opening the large one with its credit', () => {
    expect(source('book/MoveRow.tsx')).toContain('onToggle={() => setOpen((was) => !was)}');
    expect(source('moves/MoveThumb.tsx')).toContain('onPress={onToggle}');
    expect(source('moves/MoveThumb.tsx')).toContain('<KeyPress');
    expect(source('moves/MoveHelpView.tsx')).toContain('<MoveCredit kind="picture"');
    expect(source('book/ContentView.tsx')).toContain('{MOVES_COPY.movesFrom}');
  });
});
