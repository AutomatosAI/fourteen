// What the style paints the shared controls with (D-ONE-SET), as colour strings, pure: the
// foundation's own paints (src/ui/variants.ts: buttonPaint, pillPaint, segmentPaint, cardPaint) on
// Fourteen's tokens, so the primitives draw the template's plain controls in Fourteen's palette.
// The other styles' paints (Play's, HUD's, Arcade's, Candy's) went with them; the types keep their
// fields, unused ones null.

import {
  BUTTON_PAINTS,
  buttonPaint,
  cardPaint,
  pillPaint,
  segmentPaint,
  type ButtonVariant,
  type ControlPaint,
} from '../../ui/variants';
import type { Colours } from '../tokens/types';

export const NONE = 'transparent';

export type Paint = {
  readonly background: string;
  readonly border: string;
  readonly foreground: string;
};

export type PaintSet = {
  readonly rest: Paint;
  readonly pressed: Paint;
  readonly pressedOpacity: number;
};

export type PillPaints = {
  readonly rest: Paint;
  readonly pressed: Paint;
  readonly selected: Paint;
  readonly borderWidth: number;
  readonly selectedBorderWidth: number;
};

export type SegmentPaint = { readonly background: string; readonly foreground: string };

export type SegmentPaints = {
  readonly track: string;
  readonly rest: SegmentPaint;
  readonly selected: SegmentPaint;
  /** The chosen segment lifts on Studio's hairline shadow (cc-seg). */
  readonly selectedShadow: boolean;
};

/**
 * One layer of React Native's boxShadow: HUD's glow (a negative spread, no offset) or a line of
 * Arcade's window (an inset band, the bevel's offset band, the hard drop).
 */
export type GlowLayer = {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly blurRadius: number;
  readonly spreadDistance: number;
  readonly color: string;
  readonly inset?: boolean;
};

export type PanelPaint = { readonly background: string; readonly border: string };

export type PanelPaints = {
  readonly rest: PanelPaint;
  readonly pressed: PanelPaint;
  readonly selected: PanelPaint;
  readonly borderWidth: number;
  readonly selectedBorderWidth: number;
  /** A selected or live panel's glow (Arcade: its window in the accent); none where the style draws no glow. */
  readonly selectedGlow: readonly GlowLayer[] | null;
  /** The shadows every other panel wears (Arcade's window); null: the card's own shadow. */
  readonly frame: readonly GlowLayer[] | null;
};

/** The slider's colours: the filled track and its thumb, the track after it, the part past its cap. */
export type SliderPaints = {
  readonly fill: string;
  readonly track: string;
  readonly past: string;
};

export type DressPaints = {
  readonly button: Readonly<Record<ButtonVariant, PaintSet>>;
  readonly pill: PillPaints;
  readonly segment: SegmentPaints;
  readonly panel: PanelPaints;
  /** The slider's (Candy's accent on its chip); null: the foundation's primary on muted. */
  readonly slider: SliderPaints | null;
};

/** A solid button's pressed opacity (at-btn--default:hover, as the foundation's primary). */
export const SOLID_PRESSED_OPACITY = BUTTON_PAINTS.primary.pressedOpacity;
export const HAIRLINE = 1;

const paintOf = (control: Pick<ControlPaint, 'backgroundColor' | 'borderColor' | 'color'>) => ({
  background: control.backgroundColor,
  border: control.borderColor,
  foreground: control.color,
});

/** A filled control: the fill, its ink on it, pressed at the solid opacity. */
export const solid = (fill: string, ink: string): PaintSet => {
  const rest = { background: fill, border: fill, foreground: ink };
  return { rest, pressed: rest, pressedOpacity: SOLID_PRESSED_OPACITY };
};

const variants = Object.keys(BUTTON_PAINTS) as ButtonVariant[];

function foundationButtons(colours: Colours): Record<ButtonVariant, PaintSet> {
  const entries = variants.map((variant) => {
    const set: PaintSet = {
      rest: paintOf(buttonPaint(colours, variant)),
      pressed: paintOf(buttonPaint(colours, variant, { pressed: true })),
      pressedOpacity: BUTTON_PAINTS[variant].pressedOpacity,
    };
    return [variant, set] as const;
  });
  return Object.fromEntries(entries) as Record<ButtonVariant, PaintSet>;
}

/** The foundation's paints on the style's tokens. */
export function foundationPaints(colours: Colours): DressPaints {
  const rest = cardPaint(colours, false);
  const card = { background: rest.backgroundColor, border: rest.borderColor };
  const pressed = cardPaint(colours, true);
  const segment = (selected: boolean) => {
    const { backgroundColor, color } = segmentPaint(colours, selected);
    return { background: backgroundColor, foreground: color };
  };
  return {
    button: foundationButtons(colours),
    pill: {
      rest: paintOf(pillPaint(colours, false)),
      pressed: paintOf(pillPaint(colours, false, { pressed: true })),
      selected: paintOf(pillPaint(colours, true)),
      borderWidth: HAIRLINE,
      selectedBorderWidth: HAIRLINE,
    },
    segment: {
      track: colours.muted,
      rest: segment(false),
      selected: segment(true),
      selectedShadow: true,
    },
    panel: {
      rest: card,
      pressed: { background: pressed.backgroundColor, border: pressed.borderColor },
      selected: card,
      borderWidth: HAIRLINE,
      selectedBorderWidth: HAIRLINE,
      selectedGlow: null,
      frame: null,
    },
    slider: null,
  };
}
