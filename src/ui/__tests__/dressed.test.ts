// The primitives under a dress (US-016f): Fourteen has one look, the template's plain dress on
// Fourteen's tokens, in light and dark, so every face and paint is exactly what variants.ts gives
// the foundation's primitives: text on the app's own type scale, controls at their Body level in the
// design's headline weight (Inter 600), buttons at least 44 tall in and out of a panel, cards with
// no frame, and the Slider round; nothing is drawn below 11 pt. The template's Play, HUD and Arcade
// dresses, and their cases here, went with those styles.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { dressOf } from '../../styles/dress/dress';
import { ALL_STYLES } from '../../styles/dress/__tests__/fixtures';
import { MIN_TEXT_SIZE, TYPE_SPECS, type TypeRole } from '../../styles/type';
import { DRESS_MIN_HEIGHT } from '../../styles/tokens/controls';
import {
  buttonHeight,
  controlLabel,
  dressedButtonPaint,
  dressedPanelPaint,
  dressedPillPaint,
  dressedRow,
  dressedSegmentPaint,
  dressedSliderPaint,
  dressedTextFace,
  fieldLabelStyle,
  labelStyle,
  panelHeaderStyle,
} from '../dressed';
import {
  BUTTON_PAINTS,
  buttonPaint,
  cardPaint,
  pillPaint,
  segmentPaint,
  textFace,
  textRole,
  type ButtonVariant,
  type TextLevel,
} from '../variants';

const ROLES = Object.keys(TYPE_SPECS) as TypeRole[];
const LEVELS: readonly TextLevel[] = [1, 2, 3, 4, 5, 6];
const VARIANTS = Object.keys(BUTTON_PAINTS) as ButtonVariant[];
const STATES = [{}, { pressed: true }, { disabled: true }, { pressed: true, disabled: true }];
const OVERRIDES = [{}, { weight: 500 as const }, { weight: 600 as const }, { italic: true }];
/** The design's headline weight (Inter 600): every control's label. */
const HEADLINE_WEIGHT = 600;

describe('Text under a dress', () => {
  it('draws every role exactly as textFace does, in light and dark', () => {
    for (const style of ALL_STYLES) {
      for (const role of ROLES) {
        for (const overrides of OVERRIDES) {
          expect(dressedTextFace(style, role, overrides)).toEqual(
            textFace(style.tokens.type, role, overrides),
          );
        }
      }
    }
  });

  it('never draws text below 11 pt', () => {
    for (const style of ALL_STYLES) {
      for (const role of ROLES) {
        expect(dressedTextFace(style, role).fontSize, role).toBeGreaterThanOrEqual(MIN_TEXT_SIZE);
      }
    }
  });
});

describe('labels and control labels', () => {
  it("draws controls at their own Body level in the design's headline weight", () => {
    for (const style of ALL_STYLES) {
      const dress = dressOf(style);
      expect(dress.button.labelFace.weight).toBe(HEADLINE_WEIGHT);
      for (const level of LEVELS) {
        expect(controlLabel(style, dress, level)).toEqual(
          textFace(style.tokens.type, textRole('body', level), { weight: HEADLINE_WEIGHT }),
        );
        expect(controlLabel(style, dress, level, 500)).toEqual(
          textFace(style.tokens.type, textRole('body', level), { weight: 500 }),
        );
      }
    }
  });

  it("takes the label, the field's label and the panel head from the type scale", () => {
    for (const style of ALL_STYLES) {
      expect(labelStyle(style)).toBe(style.tokens.type.label);
      expect(fieldLabelStyle(style)).toEqual(textFace(style.tokens.type, 'body3', { weight: 500 }));
      expect(panelHeaderStyle(style)).toBe(style.tokens.type.eyebrow);
    }
  });

  it('sizes every label at or over 11 pt', () => {
    for (const style of ALL_STYLES) {
      const dress = dressOf(style);
      const sizes = [
        ...LEVELS.map((level) => controlLabel(style, dress, level).fontSize),
        labelStyle(style).fontSize,
        fieldLabelStyle(style).fontSize,
        panelHeaderStyle(style).fontSize,
      ];
      for (const size of sizes) expect(size).toBeGreaterThanOrEqual(MIN_TEXT_SIZE);
    }
  });
});

describe('heights', () => {
  it('raises every button to 44 in and out of a panel, a taller size keeping its own', () => {
    for (const style of ALL_STYLES) {
      const dress = dressOf(style);
      for (const { height } of Object.values(style.controls.button)) {
        for (const inPanel of [false, true]) {
          expect(buttonHeight(dress, height, inPanel)).toBe(Math.max(height, DRESS_MIN_HEIGHT));
        }
      }
      expect(buttonHeight(dress, 0, false)).toBe(DRESS_MIN_HEIGHT);
      expect(buttonHeight(dress, 0, true)).toBe(DRESS_MIN_HEIGHT);
    }
  });

  it("draws a list's row 44 tall with a 1 pt rule in the border colour", () => {
    for (const style of ALL_STYLES) {
      expect(dressedRow(dressOf(style), style.tokens.colours)).toEqual({
        minHeight: 44,
        separatorWidth: 1,
        separatorColour: style.tokens.colours.border,
      });
    }
  });
});

describe('paints', () => {
  it('paints buttons, pills and segments exactly as variants.ts', () => {
    for (const style of ALL_STYLES) {
      const dress = dressOf(style);
      const { colours } = style.tokens;
      for (const state of STATES) {
        for (const variant of VARIANTS) {
          expect(dressedButtonPaint(dress, variant, state)).toEqual(
            buttonPaint(colours, variant, state),
          );
        }
        for (const selected of [false, true]) {
          expect(dressedPillPaint(dress, selected, state)).toEqual({
            ...pillPaint(colours, selected, state),
            borderWidth: 1,
          });
        }
      }
      for (const selected of [false, true]) {
        const { backgroundColor, color } = segmentPaint(colours, selected);
        expect(dressedSegmentPaint(dress, selected)).toEqual({
          background: backgroundColor,
          foreground: color,
        });
      }
    }
  });

  it('paints cards as cardPaint, with no frame and no glow, a selected one as any card', () => {
    for (const style of ALL_STYLES) {
      const dress = dressOf(style);
      for (const pressed of [false, true]) {
        const card = cardPaint(style.tokens.colours, pressed);
        expect(dressedPanelPaint(dress, { pressed })).toEqual({
          background: card.backgroundColor,
          border: card.borderColor,
          borderWidth: 1,
          glow: null,
        });
      }
      expect(dress.paints.panel.frame).toBeNull();
      expect(dressedPanelPaint(dress, { selected: true })).toMatchObject({ glow: null });
    }
  });

  it('dims disabled controls, and presses a button to its own pressed opacity', () => {
    for (const style of ALL_STYLES) {
      const dress = dressOf(style);
      for (const variant of VARIANTS) {
        const set = dress.paints.button[variant];
        expect(dressedButtonPaint(dress, variant, { disabled: true }).opacity).toBe(
          buttonPaint(style.tokens.colours, variant, { disabled: true }).opacity,
        );
        expect(dressedButtonPaint(dress, variant, { pressed: true }).opacity).toBe(
          set.pressedOpacity,
        );
      }
    }
  });

  it('draws the slider in primary on the muted track, the page past its cap', () => {
    for (const style of ALL_STYLES) {
      const { colours } = style.tokens;
      expect(dressedSliderPaint(dressOf(style), colours)).toEqual({
        fill: colours.primary,
        track: colours.muted,
        past: colours.background,
      });
    }
  });
});

describe('the Slider', () => {
  const source = readFileSync(path.resolve(__dirname, '../Slider.tsx'), 'utf8');

  it("draws its thumb and track round, Fourteen's one look", () => {
    expect(source).toContain('const SQUARE = false;');
    expect(source).toContain('sliderShape(SQUARE)');
  });
});
