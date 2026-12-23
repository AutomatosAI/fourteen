// What an opened item is told about where it stands (list-detail.ts): its way back, and how it is
// left when what it shows is gone. An item on a screen of its own, with no frame around it, goes
// back as that screen does.

import { createContext, useContext, type ReactNode } from 'react';

import { paneHeader, type PaneBack, type PaneHeader } from './list-detail';

export type Pane = Readonly<{
  back: PaneBack;
  /** Puts the item away and shows the list. */
  toList: () => void;
  /** Leaves the item without leaving the screen, where the list is this screen's own; else null. */
  close: (() => void) | null;
}>;

const PaneContext = createContext<Pane | null>(null);

export function ItemPane({ pane, children }: Readonly<{ pane: Pane; children: ReactNode }>) {
  return <PaneContext.Provider value={pane}>{children}</PaneContext.Provider>;
}

/** The item's header: null beside its list, where the list's own title and way back serve. */
export function usePaneHeader(fallback: string): PaneHeader | null {
  const pane = useContext(PaneContext);
  if (pane === null) return { backFallback: fallback };
  return pane.back === 'none' ? null : paneHeader(pane.back, fallback, pane.toList);
}

/** What leaves the item: the frame's way where it has one, else `goBack`. */
export function usePaneClose(goBack: () => void): () => void {
  return useContext(PaneContext)?.close ?? goBack;
}
