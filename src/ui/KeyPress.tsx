// Any key's touch (PRD-008): a Pressable that sinks 2 pt while a finger is on it and comes back up
// when it lifts, on the UI thread; under Reduce Motion it does not move (its fill still changes).
// It paints nothing: the caller's `face` says how it looks at rest and held down, and its children
// draw on it. The press state is kept here, as an animated view takes no style function.

import { useEffect, useState, type ReactNode } from 'react';
import {
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { POINTER } from '../layout/pointer';
import { useReduceMotion } from '../styles/provider/reduce-motion';
import { KEY_SINK, sinkTime } from './key-motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type KeyPressProps = Omit<PressableProps, 'style' | 'children'> & {
  readonly face: (pressed: boolean) => StyleProp<ViewStyle>;
  readonly children: (pressed: boolean) => ReactNode;
};

export function KeyPress({ face, children, onPressIn, onPressOut, ...rest }: KeyPressProps) {
  const still = useReduceMotion();
  const [held, setHeld] = useState(false);
  const off = rest.disabled === true;
  const pressed = held && !off;
  // a key that went off under a finger may never hear it lift: it is up when it comes back on
  useEffect(() => {
    if (off) setHeld(false);
  }, [off]);
  const sunk = useSharedValue(0);
  useEffect(() => {
    const to = pressed && !still ? 1 : 0;
    sunk.value = withTiming(to, { duration: sinkTime(pressed, still) });
  }, [pressed, still, sunk]);
  const sink = useAnimatedStyle(() => ({ transform: [{ translateY: sunk.value * KEY_SINK }] }));
  const down = (event: GestureResponderEvent) => {
    setHeld(true);
    onPressIn?.(event);
  };
  const up = (event: GestureResponderEvent) => {
    setHeld(false);
    onPressOut?.(event);
  };
  const style = [POINTER, face(pressed), sink];
  return (
    <AnimatedPressable {...rest} onPressIn={down} onPressOut={up} style={style}>
      {children(pressed)}
    </AnimatedPressable>
  );
}
