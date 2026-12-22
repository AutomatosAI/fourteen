// The key that stands up in a well and slides to the part chosen (PRD-008): behind a part switch's
// words and the tab bar's places. It is placed at once the first time, then slides; under Reduce
// Motion it is always placed at once. Drawn only: the parts over it take the touch and are heard.

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, type LayoutChangeEvent, type LayoutRectangle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useDress } from '../styles/dress/use-dress';
import { useReduceMotion } from '../styles/provider/reduce-motion';
import { useTokens } from '../styles/theme';
import { KEY_MOTION } from './key-motion';

/**
 * The key's line, and its well's (SegmentedControl.tsx, tab-pill.ts TAB_WELL). A part's place is
 * told from outside the well's line, and an absolute child is placed from inside it.
 */
const LINE = 1;

const SLIDE = { duration: KEY_MOTION.slide, easing: Easing.out(Easing.cubic) } as const;

/** Where each part sits in its well, by its key, as the parts' own layout events tell it. */
export function usePartPlaces() {
  const [places, setPlaces] = useState<Readonly<Record<string, LayoutRectangle>>>({});
  const place = (key: string) => (event: LayoutChangeEvent) => {
    const { layout } = event.nativeEvent;
    setPlaces((known) => {
      const old = known[key];
      const same =
        old !== undefined &&
        old.x === layout.x &&
        old.y === layout.y &&
        old.width === layout.width &&
        old.height === layout.height;
      return same ? known : { ...known, [key]: layout };
    });
  };
  return { places, place };
}

export type SlidingKeyProps = {
  /** Where the chosen part sits in its well; nothing is drawn until it has been laid out. */
  readonly at: LayoutRectangle | undefined;
};

export function SlidingKey({ at }: SlidingKeyProps) {
  const { key } = useDress().paints.segment;
  const { radii } = useTokens();
  const still = useReduceMotion();
  const x = useSharedValue(at?.x ?? 0);
  const width = useSharedValue(at?.width ?? 0);
  const placed = useRef(false);
  const left = at?.x;
  const wide = at?.width;
  useEffect(() => {
    if (left === undefined || wide === undefined) return;
    const slides = placed.current && !still;
    placed.current = true;
    x.value = slides ? withTiming(left, SLIDE) : left;
    width.value = slides ? withTiming(wide, SLIDE) : wide;
  }, [left, wide, still, x, width]);
  const moved = useAnimatedStyle(() => ({
    width: width.value,
    transform: [{ translateX: x.value }],
  }));
  if (at === undefined) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessible={false}
      style={[
        styles.key,
        {
          top: at.y - LINE,
          height: at.height,
          borderRadius: radii.full,
          backgroundColor: key.background,
          borderColor: key.border,
          boxShadow: key.shadow,
        },
        moved,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  key: { position: 'absolute', left: -LINE, borderWidth: LINE },
});
