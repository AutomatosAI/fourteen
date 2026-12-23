// The two-column frame's sums (the iPad standard, T4), pure: two columns only when wide, the first
// 320 to 400 pt and the second the rest. Never three. Below wide, a list and what it opens show
// one at a time; a pane once shown stays mounted while hidden, so turning or resizing loses no
// typed word, open sheet or scroll position. In a compact window that was never wide, the pane not
// shown is never mounted.

import type { WidthClass } from './width';

export const FIRST_COLUMN = Object.freeze({ least: 320, most: 400, share: 0.38 });
/** The line between the two columns. */
export const COLUMN_LINE = 1;

/** The first column's width in the room the two share (the window less the rail). */
export function firstColumnWidth(room: number): number {
  const share = Math.round(room * FIRST_COLUMN.share);
  return Math.min(FIRST_COLUMN.most, Math.max(FIRST_COLUMN.least, share));
}

/** Which of the two a list-and-detail frame shows while there is room for one. */
export type NarrowPane = 'first' | 'second';

export type Seen = Readonly<{ first: boolean; second: boolean }>;
export const NOTHING_SEEN: Seen = Object.freeze({ first: false, second: false });

export type Pane = Readonly<{ mounted: boolean; hidden: boolean }>;
export type Panes = Readonly<{ first: Pane; second: Pane }>;

export function splitPanes(size: WidthClass, narrow: NarrowPane, seen: Seen): Panes {
  const pane = (name: NarrowPane): Pane => {
    const shown = size === 'wide' || narrow === name;
    return Object.freeze({ mounted: shown || seen[name], hidden: !shown });
  };
  return Object.freeze({ first: pane('first'), second: pane('second') });
}

/** What has been mounted so far; the same object when nothing new was. */
export function seenAfter(seen: Seen, panes: Panes): Seen {
  const first = seen.first || panes.first.mounted;
  const second = seen.second || panes.second.mounted;
  if (first === seen.first && second === seen.second) return seen;
  return Object.freeze({ first, second });
}

export type ColumnOffsets = Readonly<{ first: number; second: number }>;

/**
 * Where each column starts when one scroll becomes two: the offset was in the first's content or
 * past it, in the second's. `firstHeight` is the first's as it was stacked; 0 while unknown.
 * `headHeight` is what stood above both in the one scroll, and stays put above the two.
 */
export function toColumns(offset: number, firstHeight: number, headHeight = 0): ColumnOffsets {
  const inColumns = Math.max(0, offset - headHeight);
  const past = firstHeight > 0 && inColumns >= firstHeight;
  return Object.freeze(
    past ? { first: 0, second: inColumns - firstHeight } : { first: inColumns, second: 0 },
  );
}

/** Where the one scroll starts when two become one: the first column's place, else the second's. */
export function toStack(
  { first, second }: ColumnOffsets,
  firstHeight: number,
  headHeight = 0,
): number {
  const inColumns = first === 0 && second > 0 && firstHeight > 0 ? firstHeight + second : first;
  return inColumns > 0 ? headHeight + inColumns : 0;
}
