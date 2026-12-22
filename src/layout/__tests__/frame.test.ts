// The frame's sums at the six widths the iPad standard checks (T11: 320, 375, 744, 834, 1024 and
// 1366 pt), at the largest text size, and at the exact widths where one layout becomes the next.

import { describe, expect, it } from 'vitest';

import { tokensFor } from '../../styles/tokens';
import { MIN_TOUCH } from '../../ui/paint';
import { TAB_LABEL_SCALING } from '../../ui/tab-bar';
import { tabLabelWidth } from '../../ui/tab-pill';
import { textRole } from '../../ui/variants';
import { cardFrame } from '../card-frame';
import {
  NOTHING_SEEN,
  firstColumnWidth,
  seenAfter,
  splitPanes,
  toColumns,
  toStack,
  type NarrowPane,
  type Seen,
} from '../columns';
import {
  CARD_MARGIN,
  CARD_MOST,
  FORM_MOST,
  READING_MOST,
  cardMaxHeight,
  columnStyle,
  readingWidth,
  sheetWidth,
} from '../measures';
import { RAIL, footDrop, railRoom, railWidth, screenEdges } from '../rail';
import { widthClass, type WidthClass } from '../width';

const WIDTHS: readonly (readonly [number, WidthClass])[] = [
  [320, 'compact'],
  [375, 'compact'],
  [744, 'medium'],
  [834, 'medium'],
  [1024, 'wide'],
  [1366, 'wide'],
];
const PLACES = ['Today', 'Group', 'Boards', 'Coaches', 'Me'];
const FONT_SIZE = tokensFor('night-match', 'light').type[textRole('body', 3)].fontSize ?? 0;
/** The default, and iOS's largest accessibility size. */
const SCALES = [1, 3.12];

const railAt = (windowWidth: number, fontScale: number, safeLeft = 0) =>
  railRoom({ windowWidth, safeLeft, labels: PLACES, fontSize: FONT_SIZE, fontScale });

describe('the window’s class (T1)', () => {
  it.each(WIDTHS)('%i pt is %s', (width, size) => {
    expect(widthClass(width)).toBe(size);
  });

  it('turns at exactly 600 and 960', () => {
    expect(widthClass(599)).toBe('compact');
    expect(widthClass(599.5)).toBe('compact');
    expect(widthClass(600)).toBe('medium');
    expect(widthClass(959.5)).toBe('medium');
    expect(widthClass(960)).toBe('wide');
  });

  it('takes a width that is no number as a phone', () => {
    expect(widthClass(Number.NaN)).toBe('compact');
    expect(widthClass(0)).toBe('compact');
  });
});

describe('the rail (T3)', () => {
  it.each(SCALES)('holds every name at text size %s, shrinking no name', (fontScale) => {
    const width = railWidth({ labels: PLACES, fontSize: FONT_SIZE, fontScale });
    const room = width - (RAIL.side + RAIL.paddingX) * 2;
    for (const label of PLACES) {
      expect(tabLabelWidth(label, FONT_SIZE, fontScale)).toBeLessThanOrEqual(room);
    }
  });

  it('grows with the text, up to the tab label’s cap', () => {
    const at = (fontScale: number) => railWidth({ labels: PLACES, fontSize: FONT_SIZE, fontScale });
    expect(at(3.12)).toBeGreaterThan(at(1));
    expect(at(3.12)).toBe(at(TAB_LABEL_SCALING.maxFontSizeMultiplier));
  });

  it('stays between its narrowest and widest, and above the touch target', () => {
    const of = (labels: readonly string[]) =>
      railWidth({ labels, fontSize: FONT_SIZE, fontScale: 1 });
    expect(of([])).toBe(RAIL.least);
    expect(of(['A very long name for one place'])).toBe(RAIL.most);
    expect(RAIL.least - RAIL.side * 2).toBeGreaterThanOrEqual(MIN_TOUCH);
    expect(RAIL.minHeight).toBeGreaterThanOrEqual(MIN_TOUCH);
  });

  it.each(WIDTHS)('takes room at %i pt only from medium up (%s)', (width, size) => {
    for (const fontScale of SCALES) {
      const room = railAt(width, fontScale);
      if (size === 'compact') expect(room).toBe(0);
      else expect(room).toBeGreaterThanOrEqual(RAIL.least);
    }
  });

  it('adds the left safe area to its own width', () => {
    expect(railAt(834, 1, 44)).toBe(railAt(834, 1) + 44);
    expect(railAt(375, 1, 44)).toBe(0);
  });

  it('gives a screen beside it the bottom edge and keeps the left one itself', () => {
    const tab = Object.freeze(['top', 'left', 'right'] as const);
    expect(screenEdges(tab, false)).toBe(tab);
    expect(screenEdges(tab, true)).toEqual(['top', 'right', 'bottom']);
    const all = Object.freeze(['top', 'bottom', 'left', 'right'] as const);
    expect(screenEdges(all, true)).toEqual(['top', 'right', 'bottom']);
  });

  it('lets the bar at the foot reach the window’s edge, never under the keyboard', () => {
    expect(footDrop(true, 20, 0)).toBe(20);
    expect(footDrop(true, 20, 400)).toBe(0);
    expect(footDrop(true, 0, 0)).toBe(0);
    expect(footDrop(false, 34, 0)).toBe(0);
  });
});

describe('where one layout becomes the next', () => {
  const at = (width: number) => {
    const size = widthClass(width);
    return {
      rail: railAt(width, 1) > 0,
      card:
        cardFrame(size, 14, {
          windowWidth: width,
          windowHeight: 1000,
          keyboard: 0,
          safeTop: 24,
          safeBottom: 20,
        }) !== null,
      columns: !splitPanes(size, 'first', NOTHING_SEEN).second.hidden,
    };
  };

  it.each([
    [599, { rail: false, card: false, columns: false }],
    [600, { rail: true, card: true, columns: false }],
    [959, { rail: true, card: true, columns: false }],
    [960, { rail: true, card: true, columns: true }],
  ])('at %i pt', (width, drawn) => {
    expect(at(width)).toEqual(drawn);
  });
});

describe('two columns (T4)', () => {
  it.each(SCALES)('fit beside the rail wherever it is wide, at text size %s', (fontScale) => {
    for (const width of [960, 1024, 1366]) {
      const room = width - railAt(width, fontScale);
      const first = firstColumnWidth(room);
      expect(first).toBeGreaterThanOrEqual(320);
      expect(first).toBeLessThanOrEqual(400);
      expect(room - first).toBeGreaterThanOrEqual(first);
    }
  });

  it('stops the first column at 320 and at 400', () => {
    expect(firstColumnWidth(700)).toBe(320);
    expect(firstColumnWidth(1000)).toBe(380);
    expect(firstColumnWidth(1300)).toBe(400);
  });

  const shown = (size: WidthClass, narrow: NarrowPane, seen: Seen = NOTHING_SEEN) =>
    splitPanes(size, narrow, seen);

  it('shows both only when wide', () => {
    expect(shown('wide', 'first').second).toEqual({ mounted: true, hidden: false });
    expect(shown('medium', 'first').second).toEqual({ mounted: false, hidden: true });
  });

  it('never mounts the other pane in a window that was never wide', () => {
    expect(shown('compact', 'first').second.mounted).toBe(false);
    expect(shown('compact', 'second').first.mounted).toBe(false);
  });

  it('keeps a pane it has shown, hidden, when the window narrows', () => {
    const seen = seenAfter(NOTHING_SEEN, shown('wide', 'first'));
    expect(shown('compact', 'first', seen).second).toEqual({ mounted: true, hidden: true });
    expect(shown('compact', 'second', seen).first).toEqual({ mounted: true, hidden: true });
  });

  it('gives back the same record when nothing new was shown', () => {
    const seen = seenAfter(NOTHING_SEEN, shown('wide', 'first'));
    expect(seenAfter(seen, shown('compact', 'first', seen))).toBe(seen);
    expect(NOTHING_SEEN).toEqual({ first: false, second: false });
  });
});

describe('a list and what it opens, as the window is turned and resized (T2, T4)', () => {
  // turned, resized to a phone's width and back: what L2's places go through with a thread open
  const WINDOWS = [834, 1366, 834, 375, 1024, 320, 1366];

  it.each(['first', 'second'] as const)('never drops a pane once shown (narrow=%s)', (narrow) => {
    let seen: Seen = NOTHING_SEEN;
    for (const width of WINDOWS) {
      const panes = splitPanes(widthClass(width), narrow, seen);
      expect(panes[narrow]).toEqual({ mounted: true, hidden: false });
      expect(panes.first.mounted).toBe(seen.first || !panes.first.hidden);
      expect(panes.second.mounted).toBe(seen.second || !panes.second.hidden);
      seen = seenAfter(seen, panes);
    }
    expect(seen).toEqual({ first: true, second: true });
  });
});

describe('readable widths (T5)', () => {
  it.each(WIDTHS)('at %i pt holds words to 680 and forms to 480', (width, size) => {
    const rail = railAt(width, 3.12);
    expect(readingWidth(width, size, rail)).toBeLessThanOrEqual(
      size === 'compact' ? width : READING_MOST,
    );
    expect(columnStyle(size, 'reading')?.maxWidth).toBe(
      size === 'compact' ? undefined : READING_MOST,
    );
    expect(columnStyle(size, 'form')?.maxWidth).toBe(size === 'compact' ? undefined : FORM_MOST);
    expect(columnStyle(size, 'full')).toBeNull();
  });

  it('changes nothing at a phone’s width', () => {
    expect(columnStyle('compact', 'reading')).toBeNull();
    expect(readingWidth(375, 'compact', 0)).toBe(375);
    expect(sheetWidth(375, 'compact')).toBe(375);
  });

  it('takes the rail off a narrow medium window', () => {
    expect(readingWidth(600, 'medium', 100)).toBe(500);
    expect(readingWidth(1366, 'wide', 100)).toBe(READING_MOST);
  });
});

describe('sheets as cards (T6)', () => {
  const room = (windowWidth: number, windowHeight: number, keyboard = 0) => ({
    windowWidth,
    windowHeight,
    keyboard,
    safeTop: 24,
    safeBottom: 20,
  });

  it.each(WIDTHS)('at %i pt is %s', (width, size) => {
    const card = cardFrame(size, 32, room(width, 1000));
    if (size === 'compact') {
      expect(card).toBeNull();
      return;
    }
    expect(card?.sheet.width).toBe(CARD_MOST);
    expect(card?.sheet.borderRadius).toBe(32);
    expect(card?.dock.justifyContent).toBe('center');
  });

  it('keeps a margin in the narrowest medium window', () => {
    expect(sheetWidth(600, 'medium')).toBe(600 - CARD_MARGIN * 2);
  });

  it('fits between the safe areas, and above the keyboard', () => {
    expect(cardMaxHeight(room(1024, 1366))).toBeCloseTo(1366 * 0.84, 9);
    // landscape with a tall keyboard: 744 less the top inset, the keyboard and both margins
    expect(cardMaxHeight(room(1133, 744, 400))).toBe(744 - 24 - 400 - 48);
    expect(cardMaxHeight(room(744, 300, 400))).toBe(0);
  });
});

describe('a stacked frame keeps its place as the window turns (T2)', () => {
  it('splits one scroll into the two columns', () => {
    expect(toColumns(120, 500)).toEqual({ first: 120, second: 0 });
    expect(toColumns(650, 500)).toEqual({ first: 0, second: 150 });
    expect(toColumns(0, 500)).toEqual({ first: 0, second: 0 });
  });

  it('keeps the offset in the first column while the first’s height is not yet known', () => {
    expect(toColumns(120, 0)).toEqual({ first: 120, second: 0 });
  });

  it('joins the columns into one scroll, the main one first', () => {
    expect(toStack({ first: 120, second: 0 }, 500)).toBe(120);
    expect(toStack({ first: 0, second: 150 }, 500)).toBe(650);
    expect(toStack({ first: 120, second: 150 }, 500)).toBe(120);
    expect(toStack({ first: 0, second: 150 }, 0)).toBe(0);
  });
});
