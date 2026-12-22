// The primitives' logic, pure (PRD-001 §4.11, K5): each variant, size and state names token keys,
// and these functions turn them into the values a component paints with, so src/ui/*.tsx only
// wires. Paints follow the handoff (README 'Design Tokens' and the design system's studio.css:
// at-btn, cc-filter-pill, cc-seg, at-input, the reason chip, the count badge). The controls' sizes
// are the style's (styles/controls.ts, rule 3.5): a primitive reads them from useStyle().controls.
// The template's board status pips went with the Command Centre.

import { userMessage, isApiError, type ApiErrorKind } from '../api/errors';
import type { FieldMetrics, SegmentMetrics } from '../styles/controls';
import { TYPE_FAMILIES, fontFace } from '../styles/fonts';
import type { ColourName, Colours, DepthLayer, Tokens } from '../styles/tokens';
import {
  specsOf,
  toTypeStyle,
  type TypeOverrides,
  type TypeRole,
  type TypeScale,
  type TypeStyle,
} from '../styles/type';
import { accentTextToken, markColour } from './accent';
import { hitSlopFor, tint, touchRoom, type HitSlop, type TouchRoom } from './paint';
import { UI_COPY } from './strings';

// ── Text ────────────────────────────────────────────────────────────────────────────────────

export type TextVariant = 'title' | 'body' | 'mono' | 'eyebrow' | 'thread';
export type TextLevel = 1 | 2 | 3 | 4 | 5 | 6;
export type TextTone =
  'default' | 'muted' | 'subtle' | 'accent' | 'success' | 'info' | 'warning' | 'danger' | 'inverse';

const TITLES = ['title1', 'title2', 'title3', 'title4', 'title5', 'title6'] as const;
const BODIES = ['body1', 'body2', 'body3', 'body4', 'body5', 'body6'] as const;
const FIGURES = ['figure1', 'figure2', 'figure3'] as const;

const at = <T>(list: readonly T[], level: number): T =>
  list[Math.min(Math.max(Math.trunc(level), 1), list.length) - 1];

function threadRole(level: TextLevel | undefined): TypeRole {
  if (level === 1) return 'threadTitle1';
  if (level === 2) return 'threadTitle2';
  return 'thread';
}

/**
 * title and body levels 1–6 are the scale's sizes; mono is the label, or figure 1–3 with a level;
 * thread is the chat thread's 16/24 (D72), its levels 1 and 2 the headings in Auto's answers (19
 * and 17 pt serif) and any other level the words.
 */
export function textRole(variant: TextVariant, level?: TextLevel): TypeRole {
  if (variant === 'eyebrow') return 'eyebrow';
  if (variant === 'thread') return threadRole(level);
  if (variant === 'mono') return level === undefined ? 'label' : at(FIGURES, level);
  return at(variant === 'title' ? TITLES : BODIES, level ?? 1);
}

export const TEXT_TONES: Readonly<Record<TextTone, ColourName>> = Object.freeze({
  default: 'foreground',
  muted: 'mutedForeground',
  subtle: 'fg3',
  accent: 'accent',
  success: 'olive',
  info: 'navy',
  warning: 'warnInk',
  danger: 'destructive',
  inverse: 'primaryForeground',
});

/** Eyebrows are muted by default ('OPERATIONS · MON 19 OCT'); everything else is ink. */
export function defaultTone(variant: TextVariant): TextTone {
  return variant === 'eyebrow' ? 'muted' : 'default';
}

/**
 * The role's face from the scale, or at another weight or italic when that face is bundled. The
 * override is built from the scale's own specs (specsOf): a role keeps its own scale's size.
 */
export function textFace(
  type: TypeScale,
  role: TypeRole,
  overrides: TypeOverrides = {},
): TypeStyle {
  if (overrides.weight === undefined && !overrides.italic) return type[role];
  const spec = specsOf(type)[role];
  const weight = overrides.weight ?? spec.weight;
  const bundled = fontFace(
    TYPE_FAMILIES[spec.family],
    weight,
    overrides.italic ? 'italic' : 'normal',
  );
  return bundled ? toTypeStyle(spec, overrides) : type[role];
}

// ── Buttons ─────────────────────────────────────────────────────────────────────────────────

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost';
export type { ButtonSize, IconButtonSize } from '../styles/controls';

/** What a control is painted from: the look's colours, its surface fills and its depth. */
export type KeyTokens = Pick<Tokens, 'colours' | 'relief' | 'depth'>;

export type ControlState = { readonly pressed?: boolean; readonly disabled?: boolean };

export type ControlPaint = {
  readonly backgroundColor: string;
  readonly borderColor: string;
  /** Dashed on a control that is off: it lies flat, told by its shape and never by fading. */
  readonly borderStyle: 'solid' | 'dashed';
  readonly color: string;
  readonly boxShadow: readonly DepthLayer[];
};

/** A key's colours: its fill at rest and held down, the ink on it, and its line. */
export type KeyFace = Readonly<{ fill: string; held: string; ink: string; line: string | null }>;

const FLAT: readonly DepthLayer[] = Object.freeze([]);
const NOTHING = 'transparent';

/** Any control that is off: no fill, a dashed line in the edge colour, its words quieter. */
export function offPaint({ colours, relief }: Pick<KeyTokens, 'colours' | 'relief'>): ControlPaint {
  return {
    backgroundColor: NOTHING,
    borderColor: relief.edge,
    borderStyle: 'dashed',
    color: colours.mutedForeground,
    boxShadow: FLAT,
  };
}

/** A raised key: it stands off the page at rest and is sunk into it while held down. */
export function keyPaint(tokens: KeyTokens, face: KeyFace, state: ControlState = {}): ControlPaint {
  if (state.disabled) return offPaint(tokens);
  const fill = state.pressed ? face.held : face.fill;
  return {
    backgroundColor: fill,
    borderColor: face.line ?? fill,
    borderStyle: 'solid',
    color: face.ink,
    boxShadow: state.pressed ? tokens.depth.keyHeld : tokens.depth.key,
  };
}

/** The plain key's face (outline, secondary, an unchosen pill, the chosen part of a switch). */
export function plainKey({ colours, relief }: Pick<KeyTokens, 'colours' | 'relief'>): KeyFace {
  return {
    fill: relief.key,
    held: relief.keyHeld,
    ink: colours.foreground,
    line: colours.border,
  };
}

export const BUTTON_VARIANTS: readonly ButtonVariant[] = Object.freeze([
  'primary',
  'secondary',
  'outline',
  'ghost',
]);

/**
 * The main key (primary), the plain key (outline and secondary) and the quiet key (ghost), which is
 * only words until it is held down (PRD-008).
 */
export function buttonPaint(
  tokens: KeyTokens,
  variant: ButtonVariant,
  state: ControlState = {},
): ControlPaint {
  const { colours, relief } = tokens;
  if (variant === 'primary') {
    const { primary: fill, primaryForeground: ink } = colours;
    return keyPaint(tokens, { fill, held: relief.mainKeyHeld, ink, line: null }, state);
  }
  const plain = keyPaint(tokens, plainKey(tokens), state);
  if (variant !== 'ghost' || state.disabled || state.pressed) return plain;
  return {
    ...plain,
    backgroundColor: NOTHING,
    borderColor: NOTHING,
    color: colours.mutedForeground,
    boxShadow: FLAT,
  };
}

/** A button's label at Geist 500. */
export const BUTTON_LABEL_WEIGHT = 500;

/** at-card at rest; pressed takes the handoff's hover: --cc-hover ground, --cc-hover-border. */
export function cardPaint(
  colours: Colours,
  pressed: boolean,
): Pick<ControlPaint, 'backgroundColor' | 'borderColor'> {
  return pressed
    ? { backgroundColor: colours.ccHover, borderColor: colours.ccHoverBorder }
    : { backgroundColor: colours.card, borderColor: colours.border };
}

// ── Pills, chips, segments ──────────────────────────────────────────────────────────────────

/** The filter pill: a key filled with the ink when chosen, the plain key when not. */
export function pillPaint(
  tokens: KeyTokens,
  selected: boolean,
  state: ControlState = {},
): ControlPaint {
  const { colours } = tokens;
  if (!selected) return keyPaint(tokens, plainKey(tokens), state);
  const face = {
    fill: colours.foreground,
    held: colours.foreground,
    ink: colours.card,
    line: null,
  };
  // a chosen pill draws no press: pressing it again changes nothing
  return keyPaint(tokens, face, { disabled: state.disabled });
}

export const DOT_SIZE = 7;

/** A part of a switch: its words, quieter on the parts not chosen. The key slides behind them. */
export function segmentInk(colours: Colours, selected: boolean): string {
  return selected ? colours.foreground : colours.mutedForeground;
}

export type SegmentSlop = { readonly top: number; readonly bottom: number };

/** A segment's slop: the track's inset above and below it, all it has (a slop past it is lost). */
export function segmentSlop({ trackInset }: Pick<SegmentMetrics, 'trackInset'>): SegmentSlop {
  return { top: trackInset, bottom: trackInset };
}

export type FieldTouch = { readonly slop: HitSlop; readonly room: TouchRoom };

/**
 * The text field's touch (rules 3.2, 10.1): the slop that grows its drawn height to 44 pt, as a
 * button's does, and the room that keeps that slop inside the field's own box (a touch never lands
 * outside a parent's box), so nothing moves. A multiline area is taller than 44 and takes none.
 */
export function fieldTouch(field: FieldMetrics, multiline: boolean): FieldTouch {
  const height = multiline ? field.multilineMinHeight : field.height;
  return { slop: hitSlopFor(height), room: touchRoom(height) };
}

export type Tone = 'accent' | 'success' | 'warning' | 'info' | 'muted';

/** The reason chip: a fill of the accent that reads (accent.ts) at 10 %, its words in the ink that reads as text. */
export const TONES: Readonly<
  Record<Tone, { readonly ink: ColourName; readonly fill: ColourName; readonly alpha: number }>
> = Object.freeze({
  accent: { ink: 'accent', fill: 'accent', alpha: 0.1 },
  success: { ink: 'olive', fill: 'olive', alpha: 0.15 },
  warning: { ink: 'warnInk', fill: 'warnInk', alpha: 0.15 },
  info: { ink: 'info', fill: 'info', alpha: 0.15 },
  muted: { ink: 'mutedForeground', fill: 'muted', alpha: 1 },
});

export function tonePaint(
  colours: Colours,
  tone: Tone,
): Pick<ControlPaint, 'backgroundColor' | 'color'> {
  const spec = TONES[tone];
  const fill = markColour(colours, spec.fill);
  // the label is words: the accent is graphics only, so its words take the ink that reads as text
  const color = spec.ink === 'accent' ? colours[accentTextToken(colours)] : colours[spec.ink];
  return { backgroundColor: tint(fill, spec.alpha), color };
}

export const CHIP_PADDING_Y = 2;

// ── Counts ──────────────────────────────────────────────────────────────────────────────────

export const BADGE_MAX = 99;
export const BADGE_MIN_SIZE = 16;

/** The count badge's text: nothing at 0 (the badge hides), '99+' past the cap. */
export function badgeText(count: number, max: number = BADGE_MAX): string | null {
  if (!Number.isFinite(count) || count < 1) return null;
  const whole = Math.floor(count);
  return whole > max ? `${max}+` : String(whole);
}

export type PluralForms = { readonly one: string; readonly other: string };

/** 'question' for 1, 'questions' otherwise (the copy is English in v1). */
export function pluralForm(count: number, forms: PluralForms): string {
  return count === 1 ? forms.one : forms.other;
}

/** '1 agent', '6 agents'. */
export function countPhrase(count: number, forms: PluralForms): string {
  return `${count} ${pluralForm(count, forms)}`;
}

// ── Fields and errors ───────────────────────────────────────────────────────────────────────

export type FieldState = {
  readonly focused?: boolean;
  readonly invalid?: boolean;
  readonly disabled?: boolean;
};

export type FieldPaint = ControlPaint & {
  readonly placeholder: string;
  readonly borderWidth: number;
};

const FIELD_LINE = 1;
/** The line of a field in use, or one whose words are wrong. */
const FIELD_LINE_STRONG = 2;

/** The most a field's line can be: the field leaves this room, so its words never move. */
export const FIELD_LINE_MOST = FIELD_LINE_STRONG;

/** A well: the edge line, the accent's while in use, the warning ink's when wrong; off, it is flat. */
export function fieldPaint(tokens: KeyTokens, state: FieldState = {}): FieldPaint {
  const { colours, relief, depth } = tokens;
  const placeholder = colours.mutedForeground;
  if (state.disabled) return { ...offPaint(tokens), placeholder, borderWidth: FIELD_LINE };
  const line = state.invalid ? colours.warnInk : state.focused ? colours.ring : relief.edge;
  return {
    backgroundColor: relief.well,
    borderColor: line,
    borderStyle: 'solid',
    color: colours.foreground,
    boxShadow: depth.well,
    placeholder,
    borderWidth: state.invalid || state.focused ? FIELD_LINE_STRONG : FIELD_LINE,
  };
}

/** The line under a field: what is wrong in the warning ink, else the helper muted, else nothing. */
export function fieldNote(
  error: string | undefined,
  helper: string | undefined,
): { readonly text: string; readonly tone: 'warning' | 'muted' } | null {
  if (error !== undefined) return { text: error, tone: 'warning' };
  if (helper !== undefined) return { text: helper, tone: 'muted' };
  return null;
}

/** Kinds a retry cannot fix: sign in again, ask for access, or the thing is gone. */
const NO_RETRY: ReadonlySet<ApiErrorKind> = new Set<ApiErrorKind>([
  'auth',
  'forbidden',
  'not_found',
]);

export type ErrorCopy = {
  readonly title: string;
  readonly message: string;
  readonly canRetry: boolean;
};

/** What ErrorState shows: the taxonomy's own words (src/api/strings.ts), never internals. */
export function errorCopy(error: unknown): ErrorCopy {
  return {
    title: UI_COPY.errorTitle,
    message: userMessage(error),
    canRetry: !isApiError(error) || !NO_RETRY.has(error.kind),
  };
}
