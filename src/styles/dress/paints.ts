// What the style paints the shared controls with (D-ONE-SET), as colour strings, pure: the
// foundation's own paints (src/ui/variants.ts: buttonPaint, pillPaint, segmentInk, cardPaint) on
// Fourteen's tokens, so the primitives draw the template's plain controls in Fourteen's palette.
// The other styles' paints (Play's, HUD's, Arcade's, Candy's) went with them; the types keep their
// fields, unused ones null.

import {
  BUTTON_VARIANTS,
  buttonPaint,
  cardPaint,
  pillPaint,
  segmentInk,
  type ButtonVariant,
  type ControlPaint,
  type KeyTokens,
} from '../../ui/variants';
import type { DepthLayer } from '../tokens/types';

export type Paint = {
  readonly background: string;
  readonly border: string;
  readonly borderStyle: 'solid' | 'dashed';
  readonly foreground: string;
  readonly shadow: readonly DepthLayer[];
};

/** A control at rest, held down, and off. */
export type PaintSet = { readonly rest: Paint; readonly pressed: Paint; readonly off: Paint };

export type PillPaints = PaintSet & { readonly selected: Paint; readonly borderWidth: number };

/** A part switch: its well, and its words' two inks. The chosen part's key is a plain key. */
export type SegmentPaints = {
  readonly track: string;
  readonly line: string;
  readonly well: readonly DepthLayer[];
  readonly key: Paint;
  readonly restInk: string;
  readonly selectedInk: string;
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

export const HAIRLINE = 1;

const paintOf = (control: ControlPaint): Paint => ({
  background: control.backgroundColor,
  border: control.borderColor,
  borderStyle: control.borderStyle,
  foreground: control.color,
  shadow: control.boxShadow,
});

function buttons(tokens: KeyTokens): Record<ButtonVariant, PaintSet> {
  const entries = BUTTON_VARIANTS.map((variant) => {
    const set: PaintSet = {
      rest: paintOf(buttonPaint(tokens, variant)),
      pressed: paintOf(buttonPaint(tokens, variant, { pressed: true })),
      off: paintOf(buttonPaint(tokens, variant, { disabled: true })),
    };
    return [variant, set] as const;
  });
  return Object.fromEntries(entries) as Record<ButtonVariant, PaintSet>;
}

/** The shared controls' paints on the look's tokens. */
export function foundationPaints(tokens: KeyTokens): DressPaints {
  const { colours, relief, depth } = tokens;
  const rest = cardPaint(colours, false);
  const card = { background: rest.backgroundColor, border: rest.borderColor };
  const pressed = cardPaint(colours, true);
  const button = buttons(tokens);
  return {
    button,
    pill: {
      rest: paintOf(pillPaint(tokens, false)),
      pressed: paintOf(pillPaint(tokens, false, { pressed: true })),
      selected: paintOf(pillPaint(tokens, true)),
      off: paintOf(pillPaint(tokens, false, { disabled: true })),
      borderWidth: HAIRLINE,
    },
    segment: {
      track: relief.well,
      line: colours.border,
      well: depth.well,
      key: button.outline.rest,
      restInk: segmentInk(colours, false),
      selectedInk: segmentInk(colours, true),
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
