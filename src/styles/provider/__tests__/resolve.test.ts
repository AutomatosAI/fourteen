// resolveStyle (PRD-001 §4.6): Fourteen, the one style, by the look, Light / Dark / System and the
// phone's appearance; its tokens and roles (the look's, in the tone), radii, type and control sizes; and the motion rule (Reduce Motion stops
// every loop). The template resolved five styles and installed themes here; they went with those
// styles (TEMPLATE.md).

import { describe, expect, it } from 'vitest';

import { THEME_CHOICES, resolveScheme, type SystemScheme } from '../../theme-choice';
import { STYLE_CONTROLS } from '../../tokens/controls';
import { LOOK_IDS } from '../../tokens';
import { lookTokens } from '../../tokens/fourteen';
import { LOOK_ROLES } from '../../tokens/fourteen-roles';
import { STYLE_RADII } from '../../tokens/radii';
import { styleType } from '../../typeface/scale';
import { EDGE_WIDTH, motionOf, resolveStyle, type StyleInput } from '../resolve';

const SYSTEM_SCHEMES: readonly SystemScheme[] = ['light', 'dark', null, undefined];
const GRID = THEME_CHOICES.flatMap((scheme) =>
  SYSTEM_SCHEMES.map((systemScheme) => [scheme, systemScheme] as const),
);

const input = (overrides: Partial<StyleInput> = {}): StyleInput =>
  Object.freeze({
    look: 'night-match',
    scheme: 'system',
    systemScheme: 'light',
    reduceMotion: false,
    ...overrides,
  });

describe('resolveStyle', () => {
  it.each(GRID)(
    '%s with the phone on %s paints the scheme the choice resolves to',
    (scheme, sys) => {
      const style = resolveStyle(input({ scheme, systemScheme: sys }));
      const tone = resolveScheme(scheme, sys);
      expect(style.layout).toBe('fourteen');
      expect(style.tone).toBe(tone);
      expect(style.tokens).toBe(lookTokens('night-match', tone));
    },
  );

  it.each(LOOK_IDS)('paints %s: its tokens and its roles, in the tone on screen', (look) => {
    for (const scheme of ['light', 'dark'] as const) {
      const style = resolveStyle(input({ look, scheme }));
      expect(style.look).toBe(look);
      expect(style.tokens).toBe(lookTokens(look, scheme));
      expect(style.tokens.look).toBe(look);
      expect(style.roles).toBe(LOOK_ROLES[look][scheme]);
    }
  });

  it('follows the phone under System, light when the phone says nothing', () => {
    expect(resolveStyle(input({ systemScheme: 'dark' })).tone).toBe('dark');
    expect(resolveStyle(input({ systemScheme: null })).tone).toBe('light');
    expect(resolveStyle(input({ systemScheme: undefined })).tone).toBe('light');
  });

  it('keeps a Light or Dark choice whatever the phone says', () => {
    expect(resolveStyle(input({ scheme: 'light', systemScheme: 'dark' })).tone).toBe('light');
    expect(resolveStyle(input({ scheme: 'dark', systemScheme: 'light' })).tone).toBe('dark');
  });

  it("carries Fourteen's radii, type, control sizes and one-point edge", () => {
    const style = resolveStyle(input());
    expect(style.radii).toBe(STYLE_RADII.fourteen);
    expect(style.controls).toBe(STYLE_CONTROLS.fourteen);
    expect(style.type).toEqual(styleType({ layout: 'fourteen' }));
    expect(style.edgeWidth).toBe(EDGE_WIDTH);
    expect(EDGE_WIDTH).toBe(1);
  });

  it('is frozen', () => {
    expect(Object.isFrozen(resolveStyle(input()))).toBe(true);
  });
});

describe('motion', () => {
  it('loops unless the phone asks for Reduce Motion', () => {
    expect(motionOf(false)).toEqual({ loops: true, reason: null });
    expect(motionOf(true)).toEqual({ loops: false, reason: 'reduce-motion' });
    expect(resolveStyle(input({ reduceMotion: true })).motion).toEqual({
      loops: false,
      reason: 'reduce-motion',
    });
    expect(resolveStyle(input()).motion.loops).toBe(true);
  });
});
