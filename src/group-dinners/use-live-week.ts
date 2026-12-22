// The group's week kept fresh while it is on screen: the group's one live stream (src/chat/use-live.ts),
// which the chat has closed by being off screen, says `changed`; with no stream the week is read
// every five seconds, and with one once a minute, as the chat reads.

import { focusManager } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { LIVE_POLL_MS, POLL_MS } from '../chat/poll';
import { useLive } from '../chat/use-live';
import { useGroupDinners } from './use-group-dinners';

/** True while this screen is on top and the app is in front. */
function useOnScreen(): boolean {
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

export function useLiveWeek(week: string) {
  const onScreen = useOnScreen();
  const [up, setUp] = useState(false);
  const query = useGroupDinners(week, onScreen && (up ? LIVE_POLL_MS : POLL_MS));
  const { refetch } = query;
  const live = useLive(onScreen, () => void refetch());
  useEffect(() => setUp(live.up), [live.up]);
  return query;
}
