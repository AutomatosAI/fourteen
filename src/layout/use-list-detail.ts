// The list-and-detail frame's state on a screen (list-detail.ts): what was picked beside the list,
// and whether the screen is on top, so nothing is opened behind another one.

import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { listDetail } from './list-detail';
import { useWidthClass } from './use-layout';

export function useListDetail<T>(initial: T | null, fallback: T | null) {
  const size = useWidthClass();
  const router = useRouter();
  const navigation = useNavigation();
  const [focused, setFocused] = useState(() => navigation.isFocused());
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const [picked, setPicked] = useState<T | null>(null);
  const view = listDetail({ size, picked, initial, fallback, focused });
  /** A row's press: beside the list when wide, else the item's own screen at `path`. */
  const open = (item: T, path: string) => {
    if (view.wide) setPicked(() => item);
    else router.push(path);
  };
  return { ...view, open, setPicked };
}
