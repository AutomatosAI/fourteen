// A stacked frame's place, carried across the width where one scroll becomes two (columns.ts
// toColumns, toStack): the system would leave each at its top. Only the scrolls in use are
// listened to, so an offset the system resets as the window turns is not taken for the person's.

import { useEffect, useRef } from 'react';
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
} from 'react-native';

import { toColumns, toStack } from './columns';

type Scrolled = (event: NativeSyntheticEvent<NativeScrollEvent>) => void;

const into = (ref: { current: number }, listening: boolean): Scrolled => {
  return (event) => {
    if (listening) ref.current = event.nativeEvent.contentOffset.y;
  };
};

export function useCarriedScroll(wide: boolean) {
  const one = useRef<ScrollView>(null);
  const first = useRef<ScrollView>(null);
  const second = useRef<ScrollView>(null);
  const atOne = useRef(0);
  const atFirst = useRef(0);
  const atSecond = useRef(0);
  // the first's height as last drawn, and as last drawn stacked
  const height = useRef(0);
  const stackedHeight = useRef(0);
  // what stands above both columns, as last drawn stacked
  const headHeight = useRef(0);
  const was = useRef(wide);
  useEffect(() => {
    if (was.current === wide) return undefined;
    was.current = wide;
    const columns = toColumns(atOne.current, stackedHeight.current, headHeight.current);
    const offsets = { first: atFirst.current, second: atSecond.current };
    // after the new layout: before it there is nothing to scroll to
    const frame = requestAnimationFrame(() => {
      if (!wide) {
        // a frame that opened wide has no stacked height until that new layout
        const tall = stackedHeight.current || height.current;
        const stacked = toStack(offsets, tall, headHeight.current);
        return one.current?.scrollTo({ y: stacked, animated: false });
      }
      first.current?.scrollTo({ y: columns.first, animated: false });
      second.current?.scrollTo({ y: columns.second, animated: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [wide]);
  return {
    one: { ref: one, onScroll: into(atOne, !wide), scrollEventThrottle: 16 },
    first: { ref: first, onScroll: into(atFirst, wide), scrollEventThrottle: 16 },
    second: { ref: second, onScroll: into(atSecond, wide), scrollEventThrottle: 16 },
    onHeadLayout: (event: LayoutChangeEvent) => {
      if (!wide) headHeight.current = event.nativeEvent.layout.height;
    },
    onFirstLayout: (event: LayoutChangeEvent) => {
      height.current = event.nativeEvent.layout.height;
      if (!wide) stackedHeight.current = height.current;
    },
  };
}
