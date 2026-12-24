// True while the player is the screen on top and the app is in front. `gone` is called the moment it
// stops being so, before anything is drawn again, so the voice stops in the middle of a word: a
// screen pushed over the player, the player left, the app put away, the phone locked, or a call or a
// system sheet taking the screen (iOS 'inactive'). `back` is called as either returns.

import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

const ACTIVE = 'active';

export function useInFront(gone: () => void, back: () => void): boolean {
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(() => AppState.currentState !== 'background');
  useFocusEffect(
    useCallback(() => {
      back();
      setFocused(true);
      return () => {
        gone();
        setFocused(false);
      };
    }, [gone, back]),
  );
  useEffect(() => {
    const listening = AppState.addEventListener('change', (state) => {
      if (state !== ACTIVE) gone();
      else back();
      setActive(state === ACTIVE);
    });
    return () => listening.remove();
  }, [gone, back]);
  return focused && active;
}
