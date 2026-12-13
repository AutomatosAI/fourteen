// The dress a subtree wears (dress.ts): useDress() reads the app's style and builds its dress once
// per resolved style object, so a screen's memoised styles hold until the style changes.
// InPanelContext tells a button it sits in a panel; the Card primitive provides it.

import { createContext, useContext } from 'react';

import type { ResolvedStyle } from '../provider/resolve';
import { useStyle } from '../theme';
import { dressOf, type Dress } from './dress';

const DRESSES = new WeakMap<ResolvedStyle, Dress>();

/** The dress for a resolved style, built once per style object. */
export function dressOfStyle(style: ResolvedStyle): Dress {
  const kept = DRESSES.get(style);
  if (kept) return kept;
  const dress = dressOf(style);
  DRESSES.set(style, dress);
  return dress;
}

export function useDress(): Dress {
  return dressOfStyle(useStyle());
}

export const InPanelContext = createContext(false);

/** True inside a Card (a panel); false elsewhere. */
export function useInPanel(): boolean {
  return useContext(InPanelContext);
}
