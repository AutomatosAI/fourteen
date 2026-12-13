// The dress (D-ONE-SET): Fourteen wears the template's plain dress on its own tokens: exactly what
// the foundation draws (its paints, its radii, its control sizes), cards, dots and a plain ground,
// buttons in the design's headline (Inter 600) and labels in its mono label (JetBrains Mono 600 13,
// capitals). No dress size is below 11 pt. The template's other dresses went with their styles.

import { describe, expect, it } from 'vitest';

import { GRABBER } from '../../../ui/overlay';
import {
  BUTTON_PAINTS,
  buttonPaint,
  cardPaint,
  pillPaint,
  segmentPaint,
  type ButtonVariant,
} from '../../../ui/variants';
import { STYLE_CONTROLS } from '../../tokens/controls';
import { STYLE_RADII } from '../../tokens/radii';
import { MIN_TEXT_SIZE } from '../../type';
import { dressOf, type Dress } from '../dress';
import { ALL_STYLES, FOURTEEN_LIGHT } from './fixtures';

const VARIANTS = Object.keys(BUTTON_PAINTS) as ButtonVariant[];
const CONTROLS = STYLE_CONTROLS.fourteen;

function paintAsControl(dress: Dress, variant: ButtonVariant, pressed: boolean) {
  const set = dress.paints.button[variant];
  const chosen = pressed ? set.pressed : set.rest;
  return {
    backgroundColor: chosen.background,
    borderColor: chosen.border,
    color: chosen.foreground,
  };
}

describe('dressOf: the kinds', () => {
  it.each(ALL_STYLES.map((style) => [style.tone, style] as const))(
    'fourteen %s: cards, dots, an eyebrow head and a plain ground',
    (_tone, style) => {
      const dress = dressOf(style);
      expect(dress).toMatchObject({
        layout: 'fourteen',
        panel: 'card',
        status: 'pip',
        panelHeader: 'eyebrow',
        ground: 'plain',
        edgeWidth: 1,
      });
    },
  );

  it('freezes the dress', () => {
    expect(Object.isFrozen(dressOf(FOURTEEN_LIGHT))).toBe(true);
  });
});

describe('exactly what the foundation draws', () => {
  it("paints every button variant and state with variants.ts's buttonPaint", () => {
    for (const style of ALL_STYLES) {
      const dress = dressOf(style);
      const { colours } = style.tokens;
      for (const variant of VARIANTS) {
        const rest = buttonPaint(colours, variant);
        expect(paintAsControl(dress, variant, false)).toEqual({
          backgroundColor: rest.backgroundColor,
          borderColor: rest.borderColor,
          color: rest.color,
        });
        const pressed = buttonPaint(colours, variant, { pressed: true });
        expect(paintAsControl(dress, variant, true)).toEqual({
          backgroundColor: pressed.backgroundColor,
          borderColor: pressed.borderColor,
          color: pressed.color,
        });
        expect(dress.paints.button[variant].pressedOpacity).toBe(pressed.opacity);
      }
    }
  });

  it('paints pills, segments and cards with the foundation’s functions', () => {
    for (const style of ALL_STYLES) {
      const { paints } = dressOf(style);
      const { colours } = style.tokens;
      expect(paints.pill.selected.background).toBe(pillPaint(colours, true).backgroundColor);
      expect(paints.pill.selected.foreground).toBe(pillPaint(colours, true).color);
      expect(paints.pill.rest.border).toBe(pillPaint(colours, false).borderColor);
      expect(paints.pill.pressed.background).toBe(
        pillPaint(colours, false, { pressed: true }).backgroundColor,
      );
      expect(paints.segment.track).toBe(colours.muted);
      expect(paints.segment.selected.background).toBe(segmentPaint(colours, true).backgroundColor);
      expect(paints.segment.rest.foreground).toBe(segmentPaint(colours, false).color);
      expect(paints.segment.selectedShadow).toBe(true);
      expect(paints.panel.rest.background).toBe(cardPaint(colours, false).backgroundColor);
      expect(paints.panel.pressed.border).toBe(cardPaint(colours, true).borderColor);
      expect(paints.panel.selected).toEqual(paints.panel.rest);
      expect(paints.panel).toMatchObject({ frame: null, selectedGlow: null, borderWidth: 1 });
      expect(paints.slider).toBeNull();
    }
  });

  it("keeps Fourteen's radii, control sizes and pills", () => {
    const dress = dressOf(FOURTEEN_LIGHT);
    expect(dress.radii).toEqual(STYLE_RADII.fourteen);
    expect(dress.button.radius).toBe(STYLE_RADII.fourteen.control);
    expect(dress.sheetRadius).toBe(STYLE_RADII.fourteen.sheet);
    expect(dress.grabberRadius).toBe(GRABBER.radius);
    expect(dress.button.minHeight).toBe(CONTROLS.buttonMinHeight);
    expect(dress.button.panelMinHeight).toBe(CONTROLS.panelButtonMinHeight);
    expect(dress.button.labelSize).toBeNull();
    expect(dress.pill).toMatchObject({
      radius: STYLE_RADII.fourteen.pill,
      minHeight: CONTROLS.pillMinHeight,
      paddingX: 'space4',
    });
    expect(dress.row).toEqual({ minHeight: 44, separatorWidth: 1 });
  });

  it("dresses buttons in the design's headline and labels in its mono label", () => {
    const { button, label, pill } = dressOf(FOURTEEN_LIGHT);
    expect(button.labelFace).toEqual({ role: 'sans', weight: 600 });
    expect(button).toMatchObject({ labelCase: 'as-written', trackingEm: 0 });
    expect(label).toEqual({
      face: { role: 'mono', weight: 600 },
      size: 13,
      case: 'capitals',
      trackingEm: 0,
    });
    expect([pill.restWeight, pill.selectedWeight]).toEqual([600, 600]);
  });
});

describe('the 11 pt floor (D38)', () => {
  it('sizes no dress label below 11', () => {
    for (const style of ALL_STYLES) {
      const dress = dressOf(style);
      expect(dress.label.size).toBeGreaterThanOrEqual(MIN_TEXT_SIZE);
      expect(dress.button.labelSize ?? MIN_TEXT_SIZE).toBeGreaterThanOrEqual(MIN_TEXT_SIZE);
    }
  });

  it('keeps every button size’s label at or over 11', () => {
    for (const style of ALL_STYLES) {
      for (const metrics of Object.values(CONTROLS.button)) {
        const role = `body${metrics.level}` as const;
        expect(style.tokens.type[role].fontSize).toBeGreaterThanOrEqual(MIN_TEXT_SIZE);
      }
    }
  });
});
