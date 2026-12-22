// The selected tab's name pill, pure (TabBar.tsx only wires it): the selected place holds its icon
// and its name, while every other place shows its icon only. Two things are decided here and tested.
//
// THE FIT. Five places must fit a 320 pt phone at the largest text the bar allows (its word grows
// to twice its size, tab-bar.ts TAB_LABEL_SCALING) with no tab under the 44 pt touch target. Each
// other place keeps 44 pt at the least; the pill gets the rest of the bar at the most, and its
// name the pill less its padding, icon and gap. The name is never drawn past that room: it shrinks
// to fit (Text's `fit`, never under 11 pt) and is then cut short with an ellipsis. Where the room
// would not hold even a few letters (a bar narrower than any phone the app is for), the pill holds
// its icon only; the name is still what VoiceOver and TalkBack hear.
//
// THE PAINT. The places sit in one well at the foot and the chosen one stands up as a key (PRD-008;
// SlidingKey.tsx draws it). Its icon takes the selected-tab colour where that reads at 3 to 1 on the
// key; its name is in the main ink.

import type { Tokens } from '../styles/tokens';
import { fitScale } from '../styles/type';
import { MARK_CONTRAST, markRatio } from './accent';
import { MIN_TOUCH } from './paint';
import { TAB_LABEL_SCALING } from './tab-bar';
import type { TextLevel } from './variants';

export const TAB_PILL = Object.freeze({
  /** The pill's padding either side of its icon and name. */
  paddingX: 12,
  /** Between the icon and the name. */
  gap: 6,
  /** The pill's least height: the whole of its place in the well. */
  minHeight: 44,
  /** A letter's width as a share of the type size: wider than the face's average, to be safe. */
  letterEm: 0.62,
  /** The fewest letters (the ellipsis counted as one) worth drawing a name for. */
  leastLetters: 4,
});

/** The bar's room (PRD-008): its sides, the well's inset and line, and the least under the well. */
export const TAB_WELL = Object.freeze({ side: 16, sideNarrow: 8, inset: 4, line: 1, foot: 16 });
/** A phone narrower than this gives the bar's sides and a step of its name's size to the name. */
const NARROW = 360;
/** Callout, 15 pt: what the design's bar draws. */
const WIDE_LABEL_LEVEL: TextLevel = 3;

/** The bar's padding either side on a phone this wide. */
export function tabBarSide(windowWidth: number): number {
  return windowWidth < NARROW ? TAB_WELL.sideNarrow : TAB_WELL.side;
}

/** The name's Body level on a phone this wide: the chrome's own, a step larger where it fits. */
export function tabLabelLevel(windowWidth: number, given: TextLevel): TextLevel {
  return windowWidth < NARROW ? given : WIDE_LABEL_LEVEL;
}

/** The well's width inside its line and inset: what the places share. */
export function tabWellWidth(windowWidth: number, insets: number): number {
  const around = tabBarSide(windowWidth) + TAB_WELL.inset + TAB_WELL.line;
  return windowWidth - insets - around * 2;
}

export type TabPillFitInput = Readonly<{
  /** The bar's width inside its padding. */
  barWidth: number;
  /** How many places the bar draws. */
  count: number;
  iconSize: number;
  /** The name's type size at 100 %. */
  fontSize: number;
  /** The phone's text size, as a multiple (1 at the default). */
  fontScale: number;
}>;

export type TabPillFit = Readonly<{
  /** The most the selected tab (the pill) may be wide. */
  pillMaxWidth: number;
  /** The most the name may be wide inside the pill. */
  labelMaxWidth: number;
  /** False only where the room would not hold a few letters: the pill holds its icon only. */
  showLabel: boolean;
}>;

const finite = (value: number, otherwise: number) => (Number.isFinite(value) ? value : otherwise);

/** The name's type size as drawn: grown with the phone's text size, up to the bar's cap. */
export function tabLabelSize(fontSize: number, fontScale: number): number {
  const scale = Math.min(
    Math.max(finite(fontScale, 1), 1),
    TAB_LABEL_SCALING.maxFontSizeMultiplier,
  );
  return finite(fontSize, 0) * scale;
}

/** A safe guess at how wide a name is drawn: its letters at the letter width. */
export function tabLabelWidth(label: string, fontSize: number, fontScale: number): number {
  return [...label].length * tabLabelSize(fontSize, fontScale) * TAB_PILL.letterEm;
}

/** What the pill may take of the bar, and its name of the pill. */
export function tabPillFit(input: TabPillFitInput): TabPillFit {
  const others = Math.max(0, finite(input.count, 1) - 1) * MIN_TOUCH;
  const pillMaxWidth = Math.max(MIN_TOUCH, finite(input.barWidth, 0) - others);
  const chrome = TAB_PILL.paddingX * 2 + finite(input.iconSize, 0) + TAB_PILL.gap;
  const labelMaxWidth = Math.max(0, pillMaxWidth - chrome);
  const least =
    TAB_PILL.leastLetters * tabLabelSize(input.fontSize, input.fontScale) * TAB_PILL.letterEm;
  return Object.freeze({ pillMaxWidth, labelMaxWidth, showLabel: labelMaxWidth >= least });
}

/**
 * True where the whole name fits its room by the safe guess, once it has shrunk as far as Text's
 * `fit` lets it (fitScale: never under 11 pt); false where it is cut short with an ellipsis.
 */
export function tabLabelWhole(label: string, fit: TabPillFit, input: TabPillFitInput): boolean {
  const shrunk = tabLabelWidth(label, input.fontSize, input.fontScale) * fitScale(input.fontSize);
  return fit.showLabel && shrunk <= fit.labelMaxWidth;
}

export type TabPillPaint = Readonly<{ icon: string; label: string }>;

/**
 * The chosen place's paint on its key: its icon in the selected-tab colour where that reads on the
 * key, else in the main ink; its name always in the main ink.
 */
export function tabPillPaint(
  { colours, relief }: Pick<Tokens, 'colours' | 'relief'>,
  selectedInk: string,
): TabPillPaint {
  const reads = markRatio(selectedInk, relief.key, colours.background) >= MARK_CONTRAST;
  return Object.freeze({
    icon: reads ? selectedInk : colours.foreground,
    label: colours.foreground,
  });
}
