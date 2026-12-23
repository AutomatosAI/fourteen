// How wide things get from medium up (the iPad standard, T5 and T6): running text, forms and cards
// stop growing, and the room left over is left empty. In a compact window every answer here is the
// phone's own: nothing is limited, so nothing changes. Pure.

import { SHEET_MAX_HEIGHT_RATIO } from '../ui/overlay';
import type { WidthClass } from './width';

/** Running text is never wider than this, in points. */
export const READING_MOST = 680;
/** A form is never wider than this. */
export const FORM_MOST = 480;
/** A sheet drawn as a card is never wider than this. */
export const CARD_MOST = 560;
/** The least between a card and the window's edge. */
export const CARD_MARGIN = 24;

/** What a screen or a column holds: words, a form, or a layout that takes all the room. */
export type ContentWidth = 'reading' | 'form' | 'full';

const MOST: Readonly<Record<'reading' | 'form', number>> = Object.freeze({
  reading: READING_MOST,
  form: FORM_MOST,
});

export type ColumnStyle = Readonly<{ width: '100%'; maxWidth: number; alignSelf: 'center' }>;

/** The limit on content this wide, centred in its room; null where there is none. */
export function columnStyle(size: WidthClass, content: ContentWidth): ColumnStyle | null {
  if (size === 'compact' || content === 'full') return null;
  return Object.freeze({ width: '100%', maxWidth: MOST[content], alignSelf: 'center' });
}

/**
 * How wide a reading column is drawn, for what must be measured in points (a picture's box). In a
 * compact window it is the window's width, as before; `rail` is the room the rail takes.
 */
export function readingWidth(windowWidth: number, size: WidthClass, rail: number): number {
  if (size === 'compact') return windowWidth;
  return Math.min(READING_MOST, Math.max(0, windowWidth - rail));
}

/** How wide a column of words or a form is drawn; the window's width in a compact window. */
export function columnWidth(
  windowWidth: number,
  size: WidthClass,
  rail: number,
  content: 'reading' | 'form',
): number {
  if (size === 'compact') return windowWidth;
  return Math.min(MOST[content], readingWidth(windowWidth, size, rail));
}

/** How wide a sheet is: the window's width when compact, a card's from medium up. */
export function sheetWidth(windowWidth: number, size: WidthClass): number {
  if (size === 'compact') return windowWidth;
  return Math.min(CARD_MOST, windowWidth - CARD_MARGIN * 2);
}

export type CardRoom = Readonly<{
  windowHeight: number;
  keyboard: number;
  safeTop: number;
  safeBottom: number;
}>;

/**
 * A card's tallest: the sheet's share of the window, and no more than the room between the safe
 * areas, or between the top one and the keyboard, with its margin either side.
 */
export function cardMaxHeight({ windowHeight, keyboard, safeTop, safeBottom }: CardRoom): number {
  const under = keyboard > 0 ? keyboard : safeBottom;
  const room = windowHeight - safeTop - under - CARD_MARGIN * 2;
  return Math.max(0, Math.min(windowHeight * SHEET_MAX_HEIGHT_RATIO, room));
}
