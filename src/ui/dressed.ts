// The primitives' logic under a dress (src/styles/dress, D-ONE-SET), pure: the faces, heights and
// paints each primitive takes from the style it paints. Fourteen has one look, the template's
// plain (Studio) dress on Fourteen's tokens, so every function returns what variants.ts gives the
// foundation's primitives on useTokens(). The template's other styles' faces and frames went with
// those styles.

import type { FontWeight } from '../styles/fonts';
import type { Dress } from '../styles/dress/dress';
import type { PanelPaint, Paint, SegmentPaint, SliderPaints } from '../styles/dress/paints';
import type { ResolvedStyle } from '../styles/provider/resolve';
import type { Colours } from '../styles/tokens/types';
import type { TypeOverrides, TypeRole, TypeStyle } from '../styles/type';
import { DISABLED_OPACITY } from './paint';
import {
  textFace,
  textRole,
  type ButtonVariant,
  type ControlPaint,
  type ControlState,
  type TextLevel,
} from './variants';

// ── Text ────────────────────────────────────────────────────────────────────────────────────

/** Text's face: the app's type scale (tokens.type, Fourteen's own), at the role and overrides. */
export function dressedTextFace(
  style: ResolvedStyle,
  role: TypeRole,
  overrides: TypeOverrides = {},
): TypeStyle {
  return textFace(style.tokens.type, role, overrides);
}

/** The small label (a chip, a status's word): the scale's label, the design's mono label. */
export function labelStyle(style: ResolvedStyle): TypeStyle {
  return style.tokens.type.label;
}

/** A control's label (a button, a pill, a segment): the control's own Body level, at the dress's weight. */
export function controlLabel(
  style: ResolvedStyle,
  dress: Dress,
  level: TextLevel,
  weight: FontWeight = dress.button.labelFace.weight,
): TypeStyle {
  return textFace(style.tokens.type, textRole('body', level), { weight });
}

const FIELD_LABEL_LEVEL: TextLevel = 3;
const FIELD_LABEL_WEIGHT: FontWeight = 500;

/** A field's label: Body 3 at 500. */
export function fieldLabelStyle(style: ResolvedStyle): TypeStyle {
  return textFace(style.tokens.type, textRole('body', FIELD_LABEL_LEVEL), {
    weight: FIELD_LABEL_WEIGHT,
  });
}

/** A panel's header row: the scale's eyebrow. */
export function panelHeaderStyle(style: ResolvedStyle): TypeStyle {
  return style.tokens.type.eyebrow;
}

// ── Heights ─────────────────────────────────────────────────────────────────────────────────

/** A button's height: its size's, raised to the dress's least (HUD's 46 inside a panel). */
export function buttonHeight(dress: Dress, sizeHeight: number, inPanel: boolean): number {
  const least = inPanel ? dress.button.panelMinHeight : dress.button.minHeight;
  return Math.max(sizeHeight, least);
}

export type DressedRow = {
  readonly minHeight: number;
  readonly separatorWidth: number;
  readonly separatorColour: string;
};

/** A list's row and its rule: the foundation's 44 and 1 pt in --border; Candy's 52 and 1.5 pt. */
export function dressedRow(dress: Dress, colours: Pick<Colours, 'border'>): DressedRow {
  return { ...dress.row, separatorColour: colours.border };
}

// ── Paints ──────────────────────────────────────────────────────────────────────────────────

function control(chosen: Paint, opacity: number): ControlPaint {
  return {
    backgroundColor: chosen.background,
    borderColor: chosen.border,
    color: chosen.foreground,
    opacity,
  };
}

/** A button's paint in the dress (Studio: variants.ts buttonPaint, unchanged). */
export function dressedButtonPaint(
  dress: Dress,
  variant: ButtonVariant,
  state: ControlState = {},
): ControlPaint {
  const set = dress.paints.button[variant];
  const pressed = Boolean(state.pressed) && !state.disabled;
  const opacity = state.disabled ? DISABLED_OPACITY : pressed ? set.pressedOpacity : 1;
  return control(pressed ? set.pressed : set.rest, opacity);
}

export type PillPaint = ControlPaint & { readonly borderWidth: number };

/** A filter pill's paint (Studio: variants.ts pillPaint, unchanged), with its border's width. */
export function dressedPillPaint(
  dress: Dress,
  selected: boolean,
  state: ControlState = {},
): PillPaint {
  const { pill } = dress.paints;
  const pressed = Boolean(state.pressed) && !selected;
  const chosen = selected ? pill.selected : pressed ? pill.pressed : pill.rest;
  const opacity = state.disabled ? DISABLED_OPACITY : 1;
  return {
    ...control(chosen, opacity),
    borderWidth: selected ? pill.selectedBorderWidth : pill.borderWidth,
  };
}

/** The slider's colours: the dress's (Candy's accent on its chip), else primary on muted, the page past its cap. */
export function dressedSliderPaint(
  dress: Dress,
  colours: Pick<Colours, 'primary' | 'muted' | 'background'>,
): SliderPaints {
  return (
    dress.paints.slider ?? {
      fill: colours.primary,
      track: colours.muted,
      past: colours.background,
    }
  );
}

/** A segment's paint (Studio: variants.ts segmentPaint, unchanged). */
export function dressedSegmentPaint(dress: Dress, selected: boolean): SegmentPaint {
  const { segment } = dress.paints;
  return selected ? segment.selected : segment.rest;
}

export type PanelState = { readonly pressed?: boolean; readonly selected?: boolean };

export type DressedPanel = PanelPaint & {
  readonly borderWidth: number;
  /** HUD's glow round a selected panel, Arcade's window round any; null: the card's own shadow. */
  readonly glow: PanelGlow;
};

type PanelGlow = Dress['paints']['panel']['selectedGlow'];

/**
 * A card's or a panel's paint: pressed takes the hover, selected HUD's accent line and glow (Arcade:
 * its window in the accent); the rest wear the dress's frame (Arcade's window; none elsewhere).
 */
export function dressedPanelPaint(dress: Dress, state: PanelState = {}): DressedPanel {
  const { panel } = dress.paints;
  if (state.selected) {
    return {
      ...panel.selected,
      borderWidth: panel.selectedBorderWidth,
      glow: panel.selectedGlow,
    };
  }
  return {
    ...(state.pressed ? panel.pressed : panel.rest),
    borderWidth: panel.borderWidth,
    glow: panel.frame,
  };
}
