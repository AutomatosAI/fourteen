// The token accessor (Fourteen light and dark, frozen) and Studio's pinned type scale, which stays
// beside Fourteen's (type.ts, the app standard's rule 2.3) with its 11 pt floor (D38). Fourteen's
// tokens against the design file are src/styles/tokens/__tests__/fourteen.test.ts (it writes the
// design's colours out, which only that folder may).

import { describe, expect, it } from 'vitest';

import { FONT_FACES } from '../fonts';
import { FOURTEEN_TYPE } from '../fourteen-type';
import { tokensFor } from '../tokens';
import { FOURTEEN_COLOURS, FOURTEEN_RADII, FOURTEEN_SPACING } from '../tokens/fourteen';
import {
  MIN_TEXT_SIZE,
  STUDIO_TYPE,
  TEXT_SCALING,
  TYPE_SPECS,
  typeStyle,
  type TypeRole,
} from '../type';

describe('the typed accessor', () => {
  it('gives Fourteen light and dark, the same object each time', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const tokens = tokensFor('fourteen', scheme);
      expect(tokens).toBe(tokensFor('fourteen', scheme));
      expect(tokens.style).toBe('fourteen');
      expect(tokens.scheme).toBe(scheme);
      expect(tokens.colours).toBe(FOURTEEN_COLOURS[scheme]);
      expect(tokens.radii).toBe(FOURTEEN_RADII);
      expect(tokens.spacing).toBe(FOURTEEN_SPACING);
      expect(tokens.type).toBe(FOURTEEN_TYPE);
    }
  });

  it('is frozen: a layout cannot change a token for every other screen', () => {
    const tokens = tokensFor('fourteen', 'light');
    expect(Object.isFrozen(tokens)).toBe(true);
    expect(Object.isFrozen(tokens.colours)).toBe(true);
    expect(Object.isFrozen(tokens.shadows.toast)).toBe(true);
    expect(Object.isFrozen(tokens.thread)).toBe(true);
  });
});

describe("Studio's pinned type scale", () => {
  const roles = Object.keys(TYPE_SPECS) as TypeRole[];
  const sizesOf = (family: string, prefix: string) =>
    roles
      .filter((role) => role.startsWith(prefix) && TYPE_SPECS[role].family === family)
      .map((role) => TYPE_SPECS[role].size);

  it('has no size below 11 (D38)', () => {
    expect(MIN_TEXT_SIZE).toBe(11);
    for (const role of roles) {
      expect(STUDIO_TYPE[role].fontSize, role).toBeGreaterThanOrEqual(MIN_TEXT_SIZE);
    }
  });

  it('has the handoff sizes: Newsreader titles, Geist body, Geist Mono figures', () => {
    expect(sizesOf('serif', 'title')).toEqual([28, 23, 21, 15, 14.5, 14]);
    expect(sizesOf('sans', 'body')).toEqual([14, 13.5, 13, 12.5, 12, 11.5]);
    expect(sizesOf('mono', 'figure')).toEqual([19, 17, 15]);
  });

  it('sets the chat thread’s words at Geist 16/24, apart from the body levels (D72)', () => {
    expect(STUDIO_TYPE.thread).toEqual({
      fontFamily: 'Geist-Regular',
      fontSize: 16,
      lineHeight: 24,
      letterSpacing: 0,
    });
  });

  it('sets the headings in Auto’s answers a step above them, Newsreader 500 19 and 17 (D72)', () => {
    expect(STUDIO_TYPE.threadTitle1).toEqual({
      fontFamily: 'Newsreader16pt16pt-Medium',
      fontSize: 19,
      lineHeight: 21.85,
      letterSpacing: -0.28,
    });
    expect(STUDIO_TYPE.threadTitle2).toMatchObject({
      fontFamily: 'Newsreader16pt16pt-Medium',
      fontSize: 17,
    });
  });

  it('raises the 9-10.5 px mono labels to 11, uppercase and tracked', () => {
    for (const role of ['eyebrow', 'label'] as const) {
      expect(STUDIO_TYPE[role]).toMatchObject({
        fontFamily: 'GeistMono-SemiBold',
        fontSize: 11,
        textTransform: 'uppercase',
      });
    }
    expect(STUDIO_TYPE.label.letterSpacing).toBe(1.32); // 0.12em of 11 pt
  });

  it('sets every role on a bundled face by PostScript name', () => {
    const postscriptNames = new Set([...FONT_FACES.values()].map((face) => face.postscriptName));
    for (const role of roles)
      expect(postscriptNames.has(STUDIO_TYPE[role].fontFamily), role).toBe(true);
    expect(STUDIO_TYPE.title1).toMatchObject({
      fontFamily: 'Newsreader16pt16pt-Medium',
      lineHeight: 29.4,
      letterSpacing: -0.56,
    });
    expect(STUDIO_TYPE.body1).toMatchObject({ fontFamily: 'Geist-Regular', lineHeight: 21.7 });
    expect(STUDIO_TYPE.figure1.fontVariant).toEqual(['tabular-nums']);
  });

  it('gives a role at another bundled weight or in italic, and refuses a face not bundled', () => {
    expect(typeStyle('body5', { weight: 500 }).fontFamily).toBe('Geist-Medium');
    const italic = typeStyle('title6', { weight: 400, italic: true });
    expect(italic.fontFamily).toBe('Newsreader16pt16pt-Italic');
    expect(italic).not.toHaveProperty('fontStyle');
    expect(STUDIO_TYPE.title6).not.toHaveProperty('fontWeight');
    expect(() => typeStyle('body1', { weight: 700 })).toThrow(/not bundled/);
  });

  it('keeps Dynamic Type on', () => {
    expect(TEXT_SCALING).toEqual({ allowFontScaling: true });
  });
});
