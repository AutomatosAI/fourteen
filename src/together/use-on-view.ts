// True while this screen is on screen and the app is in front, as the chat decides it
// (src/chat/use-chat.ts): a room is read and streamed only then.

import { focusManager } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

export function useOnView(): boolean {
  const [focused, setFocused] = useState(false);
  const [front, setFront] = useState(() => focusManager.isFocused());
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useEffect(() => focusManager.subscribe((isFocused) => setFront(isFocused)), []);
  return focused && front;
}
