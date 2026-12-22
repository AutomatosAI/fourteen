// docs/app-standard.md rule 10.4, for what the app paints "in the accent". Fourteen's accent is
// graphics only (the design's rule): as a mark (a glyph, a rule, a dot, a caret) it reads at 3 to 1
// on the page and on a card in both schemes; words "in the accent" never take it, but the strong
// ink that reads as text (AA, 4.5 to 1). The lookup's fallbacks are proved on altered palettes.

import { describe, expect, it } from 'vitest';

import { contrastRatio } from '../../core/web/lib/look-kit/contrast';
import { rgba } from '../../core/web/lib/look-kit/css';
import { LOOK_IDS, tokensFor, type Colours, type Tokens } from '../../styles/tokens';
import { FILE_COLOURS } from '../../styles/tokens/fourteen';
import {
  MARK_CONTRAST,
  TEXT_CONTRAST,
  accentInk,
  accentTextToken,
  accentToken,
  markColour,
  markOn,
} from '../accent';
import { toneColour } from '../tone-colour';
import { fieldPaint, tonePaint } from '../variants';

const SCHEMES = ['light', 'dark'] as const;
const PALETTES: readonly Tokens[] = [
  ...new Set(LOOK_IDS.flatMap((look) => SCHEMES.map((scheme) => tokensFor(look, scheme)))),
];
const nameOf = (tokens: Tokens) => `${tokens.look} ${tokens.scheme}`;
/** The design file's own light colours: the lookup is proved on altered copies of them. */
const LIGHT = FILE_COLOURS.classic.light;

describe('the accent as a mark', () => {
  it.each(PALETTES.map((tokens) => [nameOf(tokens), tokens] as const))(
    '%s: it is the accent itself, and reads at 3 to 1 on the page and on a card',
    (_name, tokens) => {
      const { colours } = tokens;
      expect(accentToken(colours)).toBe('accent');
      const ink = accentInk(colours);
      expect(contrastRatio(ink, colours.background)).toBeGreaterThanOrEqual(MARK_CONTRAST);
      expect(contrastRatio(ink, colours.card)).toBeGreaterThanOrEqual(MARK_CONTRAST);
    },
  );

  it('follows the palette: an accent that is a ground, or see-through, gives way to primary', () => {
    expect(accentToken({ ...LIGHT, accent: LIGHT.background })).toBe('primary');
    expect(accentToken({ ...LIGHT, accent: `${LIGHT.accent}40` })).toBe('primary');
    expect(accentToken({ ...LIGHT, accent: `${LIGHT.accent}F8` })).toBe('accent');
  });

  it('needs the accent to read on a card as well as on the page', () => {
    expect(accentToken({ ...LIGHT, card: LIGHT.accent })).toBe('primary');
  });

  it('falls back to an ink that reads on a card too, the main ink at the last', () => {
    const primaryLost: Colours = { ...LIGHT, accent: LIGHT.background, primary: LIGHT.card };
    expect(accentToken(primaryLost)).toBe('foreground');
    const nothingReads: Colours = {
      ...LIGHT,
      accent: LIGHT.background,
      primary: LIGHT.background,
      foreground: LIGHT.background,
    };
    expect(accentToken(nothingReads)).toBe('foreground');
  });

  it('skips a candidate it cannot read or that is see-through, and never throws', () => {
    for (const accent of [
      rgba(LIGHT.accent, 0.2),
      `${LIGHT.accent}20`,
      'transparent',
      'nonsense',
    ]) {
      const palette: Colours = { ...LIGHT, accent };
      expect(() => accentToken(palette), accent).not.toThrow();
      expect(accentToken(palette), accent).toBe('primary');
    }
    expect(accentToken({ ...LIGHT, accent: rgba(LIGHT.accent, 1) })).toBe('accent');
    expect(accentToken({ ...LIGHT, accent: 'nonsense', primary: 'nonsense' })).toBe('foreground');
    expect(() => accentInk({ ...LIGHT, background: 'nonsense' })).not.toThrow();
  });

  it('decides once for a palette object', () => {
    const palette = { ...LIGHT };
    expect(accentToken(palette)).toBe('accent');
    palette.accent = palette.background; // a palette is never changed in place: the answer is kept
    expect(accentToken(palette)).toBe('accent');
    expect(accentToken({ ...palette })).toBe('primary');
  });

  it('a field in use is outlined in the accent: a mark, at 3 to 1 on all it sits on', () => {
    for (const tokens of PALETTES) {
      const { borderColor, backgroundColor } = fieldPaint(tokens, { focused: true });
      expect(borderColor).toBe(tokens.colours.accent);
      for (const ground of [backgroundColor, tokens.colours.card, tokens.colours.background]) {
        expect(contrastRatio(borderColor, ground), nameOf(tokens)).toBeGreaterThanOrEqual(
          MARK_CONTRAST,
        );
      }
    }
  });
});

describe('words in the accent (graphics only)', () => {
  it.each(PALETTES.map((tokens) => [nameOf(tokens), tokens] as const))(
    '%s: never the accent; the strong ink, reading as text on the page and a card',
    (_name, tokens) => {
      const { colours } = tokens;
      const token = accentTextToken(colours);
      expect(token).not.toBe('accent');
      expect(token).toBe('primary');
      expect(contrastRatio(colours[token], colours.background)).toBeGreaterThanOrEqual(
        TEXT_CONTRAST,
      );
      expect(contrastRatio(colours[token], colours.card)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
    },
  );

  it('the accent text tone and a chip in the accent read their words there', () => {
    for (const { colours } of PALETTES) {
      expect(toneColour(colours, 'accent')).toBe(accentTextToken(colours));
      expect(tonePaint(colours, 'accent').color).toBe(colours[accentTextToken(colours)]);
    }
  });

  it("the chip's fill is still a tint of the accent", () => {
    expect(tonePaint(LIGHT, 'accent').backgroundColor).toBe(`${LIGHT.accent}1A`);
  });

  it('falls back to the main ink where the strong ink does not read as text', () => {
    expect(accentTextToken({ ...LIGHT, primary: LIGHT.card })).toBe('foreground');
    const nothing: Colours = { ...LIGHT, primary: LIGHT.card, foreground: LIGHT.card };
    expect(accentTextToken(nothing)).toBe('foreground');
  });
});

describe("a mark on a control's own fill", () => {
  it('keeps a dot in the accent visible on a fill it reads on', () => {
    expect(markOn(LIGHT, 'accent', LIGHT.card)).toBe(LIGHT.accent);
    expect(markOn(LIGHT, 'accent', 'transparent')).toBe(LIGHT.accent);
  });

  it("uses the token's own colour where the mark would be lost in the fill", () => {
    const quiet: Colours = { ...LIGHT, accent: LIGHT.background };
    expect(markColour(quiet, 'accent')).toBe(quiet.primary);
    expect(markOn(quiet, 'accent', quiet.primary)).toBe(quiet.accent);
  });

  it('never changes a mark in another token, and never throws on a fill it cannot read', () => {
    for (const fill of [LIGHT.primary, LIGHT.card, LIGHT.foreground, 'transparent']) {
      expect(markOn(LIGHT, 'success', fill), fill).toBe(LIGHT.success);
      expect(markOn(LIGHT, 'foreground', fill), fill).toBe(LIGHT.foreground);
    }
    expect(markOn(LIGHT, 'accent', 'nonsense')).toBe(LIGHT.accent);
  });
});
