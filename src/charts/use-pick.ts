// Picking a point on a chart: a touch or a drag picks the nearest point (geometry.ts nearestIndex),
// and VoiceOver and TalkBack move point by point with the adjustable actions (swipe up or down).
// Nothing depends on hover. A scroll that wants the touch back gets it.

import type { AccessibilityActionEvent, GestureResponderEvent } from 'react-native';

import { nearestIndex } from './geometry';

export type Pick = Readonly<{
  /** The point picked, or null for none. */
  selected: number | null;
  onSelect: (index: number) => void;
}>;

/** The next point for an adjustable action: up moves on, down moves back, both stop at the ends. */
export function stepped(selected: number | null, count: number, action: string): number | null {
  if (count === 0) return null;
  const at = selected ?? count - 1;
  if (action === 'increment') return Math.min(at + 1, count - 1);
  if (action === 'decrement') return Math.max(at - 1, 0);
  return selected;
}

export function pickHandlers(xs: readonly number[], pick: Pick) {
  const choose = (event: GestureResponderEvent) => {
    const index = nearestIndex(event.nativeEvent.locationX, xs);
    if (index >= 0 && index !== pick.selected) pick.onSelect(index);
  };
  return {
    onStartShouldSetResponder: () => xs.length > 0,
    onMoveShouldSetResponder: () => xs.length > 0,
    onResponderTerminationRequest: () => true,
    onResponderGrant: choose,
    onResponderMove: choose,
    accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }] as const,
    onAccessibilityAction: (event: AccessibilityActionEvent) => {
      const next = stepped(pick.selected, xs.length, event.nativeEvent.actionName);
      if (next !== null && next !== pick.selected) pick.onSelect(next);
    },
  };
}
