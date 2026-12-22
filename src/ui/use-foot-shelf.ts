// The foot's shelf (foot-shelf.ts) as hooks: a screen holds one while it is the one in front, so a
// screen pushed over it gets the tab bar's own top back; the tab bar reads it.

import { useFocusEffect } from 'expo-router';
import { useCallback, useSyncExternalStore } from 'react';

import { hasShelf, holdShelf, watchShelves } from './foot-shelf';

export function useHoldShelf(place: string): void {
  useFocusEffect(useCallback(() => holdShelf(place), [place]));
}

export function useHasShelf(place: string): boolean {
  return useSyncExternalStore(watchShelves, () => hasShelf(place));
}
