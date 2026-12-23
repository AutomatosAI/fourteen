// True while this screen is on screen and the app is in front, as the chat decides it
// (src/chat/use-chat.ts): a room is read and streamed only then.

import { focusManager } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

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

/** `run` while this screen is the one on top, and nothing once another is or it has closed: an answer
 * that comes late never closes the screen the person has gone to since. */
export function useWhileOnTop(run: () => void): () => void {
  const onTop = useRef(false);
  useFocusEffect(
    useCallback(() => {
      onTop.current = true;
      return () => {
        onTop.current = false;
      };
    }, []),
  );
  return useCallback(() => {
    if (onTop.current) run();
  }, [run]);
}
