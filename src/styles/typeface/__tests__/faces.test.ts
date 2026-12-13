// The faces the one style draws with (typeface/faces.ts): Inter Tight 800 for display words and
// titles, Inter 400-600 for reading text, JetBrains Mono 600 for labels, each an embedded TTF.
// The template's other styles' faces went with them.

import { describe, expect, it } from 'vitest';

import { FONT_FACES, FONT_FAMILIES as F, fontFace } from '../../fonts';
import { STYLE_FACES, faceFor, facesOf, pickFace } from '../faces';

const face = (family: string, weight: number, style = 'normal') => ({ family, weight, style });

describe('STYLE_FACES', () => {
  it("gives Fourteen the design's faces", () => {
    expect(STYLE_FACES.fourteen).toEqual({
      display: { heading: face(F.interTight, 800) },
      body: [face(F.inter, 400), face(F.inter, 500), face(F.inter, 600)],
      mono: [face(F.jetbrainsMono, 600)],
    });
    expect(Object.keys(STYLE_FACES)).toEqual(['fourteen']);
  });

  it('asks only for faces the app embeds (FONT_FACES)', () => {
    for (const item of facesOf(STYLE_FACES.fourteen)) {
      const bundled = fontFace(item.family, item.weight, item.style);
      expect({ ...item, load: bundled?.load }).toEqual({ ...item, load: 'embedded' });
    }
  });

  it('is frozen', () => {
    expect(Object.isFrozen(STYLE_FACES)).toBe(true);
    expect(Object.isFrozen(STYLE_FACES.fourteen)).toBe(true);
    expect(Object.isFrozen(STYLE_FACES.fourteen.body)).toBe(true);
  });
});

describe('pickFace', () => {
  const { body, mono } = STYLE_FACES.fourteen;

  it('takes the weight asked for when the role has it', () => {
    expect(pickFace(body, 500)).toEqual(face(F.inter, 500));
  });

  it('draws a heavier weight at the heaviest the role has', () => {
    expect(pickFace(body, 800)).toEqual(face(F.inter, 600));
    expect(pickFace(mono, 700)).toEqual(face(F.jetbrainsMono, 600));
  });

  it('draws a lighter weight than any at the lightest the role has', () => {
    expect(pickFace(mono, 400)).toEqual(face(F.jetbrainsMono, 600));
  });

  it('throws for a role with no faces', () => {
    expect(() => pickFace([], 400)).toThrow();
  });
});

describe('faceFor', () => {
  it("names the face as React Native needs it: the TTF's PostScript name", () => {
    expect(faceFor(F.interTight, 800)).toBe('InterTight-ExtraBold');
    expect(faceFor(F.inter, 400)).toBe('Inter-Regular');
    expect(faceFor(F.inter, 600)).toBe('Inter-SemiBold');
    expect(faceFor(F.jetbrainsMono, 600)).toBe('JetBrainsMono-SemiBold');
    expect(faceFor(F.newsreader, 500, 'italic')).toBe('Newsreader16pt16pt-MediumItalic');
  });

  it('throws for a face the app does not bundle', () => {
    expect(() => faceFor(F.interTight, 400)).toThrow(/not bundled/);
  });

  it('only ever returns a bundled PostScript name', () => {
    const names = new Set([...FONT_FACES.values()].map((item) => item.postscriptName));
    for (const item of facesOf(STYLE_FACES.fourteen)) {
      expect(names.has(faceFor(item.family, item.weight, item.style))).toBe(true);
    }
  });
});
