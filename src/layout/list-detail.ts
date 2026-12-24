// A list beside what it opens (the iPad standard, T4), pure. Wide, both show and a press changes
// what stands beside the list; narrower, one shows at a time and a press opens the item's own
// screen. What was picked beside the list, or touched there, is what stays on screen when the window
// narrows. On an item's own screen the route alone says which item it is, and a press there changes the
// route (use-list-detail.ts): so a link to that item always shows it, whatever was opened there before.

import type { NarrowPane } from './columns';
import type { WidthClass } from './width';

/** How the opened item goes back: not at all beside its list, to the list, or by the route. */
export type PaneBack = 'none' | 'list' | 'route';

export type ListDetailInput<T> = Readonly<{
  size: WidthClass;
  /** Picked beside the list, on the list's own screen. */
  picked: T | null;
  /** Named by the route: the item's own screen. */
  initial: T | null;
  /** What stands beside the list before anything is picked. */
  fallback: T | null;
  /** This screen is the one on top. */
  focused: boolean;
}>;

export type ListDetailView<T> = Readonly<{
  wide: boolean;
  /** The item drawn, or null. */
  shown: T | null;
  /** Which pane shows while there is room for one. */
  narrow: NarrowPane;
  /** The row marked as the one beside the list. */
  marked: T | null;
  back: PaneBack;
}>;

export function listDetail<T>(input: ListDetailInput<T>): ListDetailView<T> {
  const { size, picked, initial, fallback, focused } = input;
  const wide = size === 'wide';
  const chosen = initial ?? picked;
  const shown = chosen ?? (wide && focused ? fallback : null);
  return Object.freeze({
    wide,
    shown,
    narrow: chosen === null ? 'first' : 'second',
    marked: wide ? shown : null,
    back: wide ? 'none' : initial === null ? 'list' : 'route',
  });
}

export type PaneHeader = Readonly<{ root?: boolean; onBack?: () => void; backFallback?: string }>;

/** The header's way back for an opened item (ui/Header.tsx). */
export function paneHeader(back: PaneBack, fallback: string, toList: () => void): PaneHeader {
  if (back === 'none') return { root: true };
  return back === 'list' ? { onBack: toList } : { backFallback: fallback };
}
