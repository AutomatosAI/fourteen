// docs/app-standard.md rule 10.4, the one test over every pair: each text colour on each ground
// the primitives draw it on, in every look's palettes (four looks, light and dark), at WCAG AA
// (4.5:1). The app's own roles (a dry day, a coach's name, your bubble) are role-contrast.test.ts.
// The palettes, the pairs (TEXT_ON) and the KNOWN list are the app's settings
// (src/release/__tests__/settings/contrast.ts). KNOWN is the list of pairs that read under AA
// today, each with what it measures and why it stands: a pair that gets worse, a new one, and one
// that was fixed but is still listed all fail. Fourteen's accent is graphics only: it is held at
// 3 to 1 as a mark on the page and on a card, and words in the accent tone are drawn in the strong
// ink, measured at AA. The depth design's marks (PRD-008: the line round a field and a switch, the
// thumb on a switch that is on, every lit part on its hole) are held at 3 to 1 and the words on its
// keys at AA in every palette, with no known list, and a filter pill's count, idle, pressed and
// selected, at AA on the ground its pill shows, in both schemes. The thumb of a switch that is off
// is told from its well by its shadow and its side, with the word Off beside it.

import { describe, expect, it } from 'vitest';

import { contrastRatio, mixHex } from '../../core/web/lib/look-kit/contrast';
import { rgba } from '../../core/web/lib/look-kit/css';
import { CONTRAST_PALETTES, KNOWN, TEXT_ON } from '../../release/__tests__/settings/contrast';
import { MARK_CONTRAST } from '../../ui/accent';
import { pillCount } from '../../ui/pill-count';
import { switchFace } from '../../ui/switch-model';
import { toneColour } from '../../ui/tone-colour';
import { TEXT_TONES, type TextTone } from '../../ui/variants';
import { AA_TEXT, contrastFailures, solidOver, textOnFor } from '../contrast';
import {
  LOOK_IDS,
  LOOK_ROLES,
  STYLE_IDS,
  type ColourName,
  type Colours,
  type Tokens,
} from '../tokens';
import { FOURTEEN_COLOURS } from '../tokens/fourteen';
import { dressOf } from '../dress/dress';
import { ALL_STYLES } from '../dress/__tests__/fixtures';

const DECIMALS = 100;
const floor2 = (ratio: number) => Math.floor(ratio * DECIMALS) / DECIMALS;

const PALETTES = CONTRAST_PALETTES;
const nameOf = (tokens: Tokens) => `${tokens.look} ${tokens.scheme}`;

const found = PALETTES.flatMap((tokens) =>
  contrastFailures(tokens.colours, textOnFor(tokens.colours, TEXT_ON)).map((failure) => ({
    pair: `${nameOf(tokens)}: ${failure.text} on ${failure.ground}`,
    ratio: floor2(failure.ratio),
  })),
);

describe('every text colour on every ground, in every palette (rule 10.4)', () => {
  it('covers every look in both schemes, and every built-in style', () => {
    const names = LOOK_IDS.flatMap((look) => [`${look} dark`, `${look} light`]);
    expect(PALETTES.map(nameOf).sort()).toEqual([...names].sort());
    expect(PALETTES).toHaveLength(8);
    expect(new Set(PALETTES.map((tokens) => tokens.style))).toEqual(new Set(STYLE_IDS));
  });

  it('reads at AA, but for the pairs listed as known', () => {
    expect(found.map((each) => each.pair).sort()).toEqual(KNOWN.map((each) => each.pair).sort());
  });

  for (const { pair, ratio, why } of KNOWN) {
    it(`${pair} is no worse than when it was listed (${ratio}:1)`, () => {
      const now = found.find((each) => each.pair === pair);
      expect(now?.ratio, why).toBeGreaterThanOrEqual(ratio);
      expect(why).not.toBe('');
    });
  }

  it('every pair names a colour of the shape, and no pair is listed twice', () => {
    const names = new Set(Object.keys(FOURTEEN_COLOURS.light));
    for (const [text, grounds] of TEXT_ON) {
      expect(names.has(text), text).toBe(true);
      for (const ground of grounds) expect(names.has(ground), ground).toBe(true);
    }
    expect(new Set(TEXT_ON.map(([text]) => text)).size).toBe(TEXT_ON.length);
  });

  it('measures every tone the Text primitive can paint', () => {
    const measured = new Set<ColourName>(TEXT_ON.map(([text]) => text));
    for (const tone of Object.keys(TEXT_TONES) as TextTone[]) {
      expect(measured.has(TEXT_TONES[tone]), tone).toBe(true);
    }
  });

  it("measures a state's words and the two quieter inks on the page and on a card (rule 2.1)", () => {
    const grounds = new Map(TEXT_ON.map(([text, on]) => [text, on]));
    const tones: readonly TextTone[] = ['success', 'info', 'warning', 'danger', 'muted', 'subtle'];
    for (const tone of tones) {
      expect(grounds.get(TEXT_TONES[tone]), tone).toEqual(
        expect.arrayContaining(['background', 'card']),
      );
    }
    expect(TEXT_TONES.danger).toBe('destructive');
    expect(TEXT_TONES.subtle).toBe('fg3');
  });
});

describe("the controls' marks, in every palette (rule 10.4: 3 to 1; PRD-008)", () => {
  const under = (tokens: Tokens, pairs: readonly (readonly [string, string, string])[]) =>
    pairs.flatMap(([name, mark, ground]) => {
      const ratio = contrastRatio(mark, ground);
      return ratio >= MARK_CONTRAST ? [] : [`${nameOf(tokens)}: ${name} ${floor2(ratio)}`];
    });

  it.each(PALETTES)(
    '$look $scheme: the line of a field and of a switch that is off, on all it sits on',
    (tokens) => {
      const { colours, relief } = tokens;
      const { edge, on, thumb } = switchFace(tokens);
      expect(edge).toBe(relief.edge);
      expect(
        under(tokens, [
          ['the edge line on the page', edge, colours.background],
          ['the edge line on a card', edge, colours.card],
          ['the edge line on its own well', edge, relief.well],
          ['a switch that is on, on the page', on, colours.background],
          ['a switch that is on, on a card', on, colours.card],
          ['the thumb on a switch that is on', thumb, on],
        ]),
      ).toEqual([]);
    },
  );

  it.each(PALETTES)('$look $scheme: every lit part, top to bottom, on a hole', (tokens) => {
    const { relief } = tokens;
    const pairs = Object.entries(relief.lit).flatMap(([name, { top, bottom }]) => [
      [`${name}'s top`, top, relief.well] as const,
      [`${name}'s bottom`, bottom, relief.well] as const,
    ]);
    expect(
      under(tokens, [...pairs, ['a week that is over', relief.pastWeek, relief.well]]),
    ).toEqual([]);
  });

  it.each(PALETTES)('$look $scheme: the words on every key and in a well at AA', (tokens) => {
    const { colours, look, relief, scheme } = tokens;
    const { dry, dryForeground } = LOOK_ROLES[look][scheme];
    const words = [
      ['the main key', colours.primaryForeground, colours.primary],
      ['the main key, held', colours.primaryForeground, relief.mainKeyHeld],
      ['Yes', dryForeground, dry],
      ['Yes, held', dryForeground, relief.dryHeld],
      ['a plain key', colours.foreground, relief.key],
      ['a plain key, held', colours.foreground, relief.keyHeld],
      ['what is typed', colours.foreground, relief.well],
      ['a placeholder, and a part not chosen', colours.mutedForeground, relief.well],
      ['a control that is off, on the page', colours.mutedForeground, colours.background],
      ['a control that is off, on a card', colours.mutedForeground, colours.card],
    ] as const;
    const failed = words.filter(([, ink, ground]) => contrastRatio(ink, ground) < AA_TEXT);
    expect(failed.map(([name]) => name)).toEqual([]);
  });
});

describe("a filter pill's count, in every style's dress (rule 10.5: AA)", () => {
  const counts = ALL_STYLES.flatMap((style, index) => {
    const dress = dressOf(style);
    const page = style.tokens.colours.background;
    const states = [
      ['idle', { selected: false }],
      ['pressed', { selected: false, pressed: true }],
      ['selected', { selected: true }],
    ] as const;
    return states.flatMap(([state, pill]) => {
      const { colour, ground, measured } = pillCount(dress, pill, page);
      const name = `${style.tokens.look} ${style.tokens.scheme} #${index}`;
      if (!measured) return [`${name} ${state}: a colour that cannot be read`];
      const ratio = contrastRatio(colour, ground);
      return ratio >= AA_TEXT ? [] : [`${name} ${state} ${floor2(ratio)}`];
    });
  });

  it('idle, pressed and selected, each on the ground its pill shows', () => {
    expect(counts).toEqual([]);
  });
});

describe('the accent, graphics only (rule 10.4: 3 to 1 as a mark, never words)', () => {
  const GROUNDS: readonly ColourName[] = ['background', 'card'];

  it.each(PALETTES)(
    '$look $scheme: the accent reads at 3 to 1 on the page and on a card',
    (tokens) => {
      const marks = contrastFailures(tokens.colours, [['accent', GROUNDS]], MARK_CONTRAST);
      expect(marks).toEqual([]);
    },
  );

  it("light's accent is under AA as text, so words in the accent tone take the strong ink", () => {
    const light = FOURTEEN_COLOURS.light;
    expect(contrastFailures(light, [['accent', GROUNDS]])).toHaveLength(2);
    expect(contrastFailures(light, [['primary', GROUNDS]])).toEqual([]);
  });

  it.each(PALETTES)('$look $scheme: the accent tone is drawn in the primary ink', (tokens) => {
    expect(toneColour(tokens.colours, 'accent')).toBe('primary');
    expect(toneColour(tokens.colours, 'muted')).toBe(TEXT_TONES.muted);
  });

  it('the pairs for a palette measure the token it draws', () => {
    const drawn = textOnFor(FOURTEEN_COLOURS.light, TEXT_ON).map(([text]) => text);
    expect(drawn).toContain('primary');
    expect(drawn).not.toContain('accent');
  });
});

describe('contrastFailures', () => {
  const WHITE = FOURTEEN_COLOURS.light.card;
  const INK = FOURTEEN_COLOURS.light.foreground;
  const palette = (over: Partial<Colours>): Colours => ({ ...FOURTEEN_COLOURS.light, ...over });

  it('is empty for a pair at or over the least ratio, and names one under it', () => {
    expect(contrastFailures(palette({}), [['foreground', ['card']]])).toEqual([]);
    const same = contrastFailures(palette({ foreground: WHITE }), [['foreground', ['card']]]);
    expect(same).toEqual([{ text: 'foreground', ground: 'card', ratio: 1 }]);
  });

  it('takes its own least ratio', () => {
    const pairs = [['accent', ['background']]] as const;
    expect(contrastFailures(palette({}), pairs, AA_TEXT)).toHaveLength(1);
    expect(contrastFailures(palette({}), pairs, 3)).toEqual([]);
  });

  it('blends a text colour that carries transparency over its ground first (rule 10.5)', () => {
    const clear = `${INK}00`;
    const solid = `${INK}FF`;
    expect(solidOver(clear, WHITE)).toBe(WHITE);
    expect(solidOver(solid, WHITE)).toBe(INK);
    expect(solidOver(INK, WHITE)).toBe(INK);
    expect(
      contrastFailures(palette({ foreground: clear }), [['foreground', ['card']]]),
    ).toHaveLength(1);
    expect(contrastFailures(palette({ foreground: solid }), [['foreground', ['card']]])).toEqual(
      [],
    );
  });

  it('measures a ground that carries transparency as it sits on the page', () => {
    const pairs = [['foreground', ['card']]] as const;
    const inkCard = `${INK}FF`;
    const noCard = `${INK}00`;
    expect(contrastFailures(palette({ card: inkCard }), pairs)).toEqual([
      { text: 'foreground', ground: 'card', ratio: 1 },
    ]);
    expect(contrastFailures(palette({ card: noCard }), pairs)).toEqual([]);
  });

  it("reads a style's own see-through colours (the vendored rgba), and no paint as the ground", () => {
    expect(solidOver('transparent', WHITE)).toBe(WHITE);
    expect(solidOver(rgba(INK, 1), WHITE)).toBe(INK);
    expect(solidOver(rgba(INK, 0), WHITE)).toBe(WHITE);
    expect(solidOver(rgba(INK, 0.5), WHITE)).toBe(mixHex(WHITE, INK, 0.5));
  });

  it('fails plainly, naming it, on a token it cannot read: never passes, never a parse error', () => {
    expect(() => solidOver('nonsense', WHITE)).toThrow(/nonsense is not a colour this can read/);
    expect(() => contrastFailures(palette({ muted: 'red' }), [['foreground', ['muted']]])).toThrow(
      /red is not a colour this can read/,
    );
    expect(() => contrastFailures(palette({ background: 'red' }), TEXT_ON)).toThrow(
      /red is not a colour this can read/,
    );
  });

  it('refuses to blend over a ground that is not solid, and a page that is not', () => {
    const veil = `${WHITE}80`;
    expect(() => solidOver(`${INK}80`, veil)).toThrow(/carries transparency/);
    expect(() => contrastFailures(palette({ background: veil }), TEXT_ON)).toThrow(
      /page is opaque/,
    );
  });
});
