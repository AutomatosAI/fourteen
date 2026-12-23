// The rail's sums (the iPad standard, T3), pure: how wide the places' rail is for its names, which
// safe-area edges a screen beside it takes, and how far the bar at the foot reaches down.

import type { Edge } from 'react-native-safe-area-context';

import { tabLabelWidth } from '../ui/tab-pill';
import { widthClass } from './width';

export const RAIL = Object.freeze({
  /** The rail's narrowest and widest, without the safe area's inset. */
  least: 88,
  most: 168,
  /** Either side of a place's key, and either side of its name inside the key. */
  side: 8,
  paddingX: 8,
  /** A place's least height, its gap to the next, and between its icon and its name. */
  minHeight: 56,
  gap: 8,
  iconGap: 4,
});

export type RailWidthInput = Readonly<{
  labels: readonly string[];
  /** The name's type size at 100 %, and the phone's text size as a multiple. */
  fontSize: number;
  fontScale: number;
}>;

/** Room for the longest name, between the narrowest and the widest; a longer one shrinks. */
export function railWidth({ labels, fontSize, fontScale }: RailWidthInput): number {
  const longest = Math.max(0, ...labels.map((label) => tabLabelWidth(label, fontSize, fontScale)));
  const wanted = Math.ceil(longest + (RAIL.side + RAIL.paddingX) * 2);
  return Math.min(RAIL.most, Math.max(RAIL.least, wanted));
}

export type RailRoomInput = RailWidthInput & Readonly<{ windowWidth: number; safeLeft: number }>;

/** The room the rail takes from the window, its safe area included; none when compact. */
export function railRoom({ windowWidth, safeLeft, ...names }: RailRoomInput): number {
  return widthClass(windowWidth) === 'compact' ? 0 : railWidth(names) + safeLeft;
}

/**
 * A screen's safe-area edges. Beside the rail there is no bar at the foot to keep the bottom one,
 * so the screen takes it back; and the rail stands at the leading edge and keeps the left one.
 * With no rail its edges are its own, untouched.
 */
export function screenEdges(edges: readonly Edge[], railed: boolean): readonly Edge[] {
  if (!railed) return edges;
  const kept = edges.filter((edge) => edge !== 'left' && edge !== 'bottom');
  return Object.freeze([...kept, 'bottom' as const]);
}

/**
 * How far the bar at the foot (ui/Foot) reaches down past its screen's content, so that beside the
 * rail its ground runs to the window's edge, as it runs into the tab bar below it on a phone. None
 * with no rail, nor while the keyboard is up: it stands on the keyboard then.
 */
export function footDrop(railed: boolean, safeBottom: number, keyboard: number): number {
  if (!railed || keyboard > 0) return 0;
  return Math.max(0, safeBottom);
}
