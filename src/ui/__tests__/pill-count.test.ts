// A filter pill's count (rule 10.5): a colour, never an opacity on the text, so the contrast test
// can hold it at AA in both of Fourteen's schemes (src/styles/__tests__/contrast.test.ts). It is
// the pill's ink at three quarters over the ground the pill shows, as it always looked, and the ink
// itself where that would read under AA. The template's HUD and Candy cases (a pill with no fill,
// a chosen pill whose quiet count read under AA) are kept on a dress changed in the test.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { AA_TEXT, contrastRatio, mixHex } from '../../core/web/lib/look-kit/contrast';
import { dressOf } from '../../styles/dress/dress';
import type { Dress } from '../../styles/dress/dress';
import { FOURTEEN_LIGHT } from '../../styles/dress/__tests__/fixtures';
import type { Paint } from '../../styles/dress/paints';
import { PILL_COUNT_ALPHA, pillCount } from '../pill-count';

const LIGHT = FOURTEEN_LIGHT.tokens.colours;
/** An unchosen pill is a plain key (PRD-008). */
const KEY = FOURTEEN_LIGHT.tokens.relief.key;
const DRESS = dressOf(FOURTEEN_LIGHT);

/** Fourteen's dress with one of its pill's paints replaced. */
function withPill(state: 'rest' | 'selected', paint: Partial<Paint>): Dress {
  const { pill } = DRESS.paints;
  return {
    ...DRESS,
    paints: { ...DRESS.paints, pill: { ...pill, [state]: { ...pill[state], ...paint } } },
  };
}

const pill = readFileSync(path.resolve(__dirname, '..', 'Pill.tsx'), 'utf8');

describe("a pill's count", () => {
  it('is drawn in a colour, never an opacity (read from source)', () => {
    expect(pill).toContain('pillCount(dress, { selected, pressed }, colours.background).colour;');
    expect(pill).toContain('<Text variant="mono" style={{ color: countInk(pressed) }}>');
    expect(pill).not.toMatch(/opacity: PILL_COUNT/);
  });

  it("is the pill's ink at three quarters over the pill, as it looked before", () => {
    const idle = pillCount(DRESS, { selected: false }, LIGHT.background);
    expect(PILL_COUNT_ALPHA).toBe(0.75);
    expect(idle).toEqual({
      ground: KEY,
      colour: mixHex(KEY, LIGHT.foreground, PILL_COUNT_ALPHA),
      measured: true,
    });
  });

  it('shows the page where the pill has no fill', () => {
    const clear = withPill('rest', { background: 'transparent' });
    expect(pillCount(clear, { selected: false }, LIGHT.background).ground).toBe(LIGHT.background);
  });

  it('is read on the pressed fill while a finger is on it, and a chosen pill draws no press', () => {
    const pressed = pillCount(DRESS, { selected: false, pressed: true }, LIGHT.background);
    expect(pressed.ground).toBe(DRESS.paints.pill.pressed.background);
    expect(pillCount(DRESS, { selected: true, pressed: true }, LIGHT.background)).toEqual(
      pillCount(DRESS, { selected: true }, LIGHT.background),
    );
  });

  it('never throws on a colour it cannot read: the ink as written, not measured', () => {
    const odd = withPill('rest', { background: 'not a colour' });
    expect(pillCount(odd, { selected: false }, LIGHT.background)).toEqual({
      colour: DRESS.paints.pill.rest.foreground,
      ground: LIGHT.background,
      measured: false,
    });
    // a pill with no fill shows the page, which here cannot be read
    const clear = withPill('rest', { background: 'transparent' });
    expect(pillCount(clear, { selected: false }, 'nonsense').measured).toBe(false);
  });

  it('takes the ink itself where three quarters would read under AA', () => {
    const dress = withPill('selected', { background: LIGHT.background, foreground: LIGHT.fg3 });
    const chosen = pillCount(dress, { selected: true }, LIGHT.background);
    const ink = LIGHT.fg3;
    expect(contrastRatio(mixHex(chosen.ground, ink, PILL_COUNT_ALPHA), chosen.ground)).toBeLessThan(
      AA_TEXT,
    );
    expect(chosen.colour).toBe(ink);
    expect(contrastRatio(chosen.colour, chosen.ground)).toBeGreaterThanOrEqual(AA_TEXT);
  });
});
