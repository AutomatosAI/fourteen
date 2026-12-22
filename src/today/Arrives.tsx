// How Today changes after an answer (PRD-008; key-motion.ts YES_MOTION): the day's mark grows into its
// place, the score and the dry card fade to what they now say. Only a change moves: what is there
// when the screen opens is drawn as it is, and under Reduce Motion everything is.

import { useEffect, useRef, type ReactNode } from 'react';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { useReduceMotion } from '../styles/provider/reduce-motion';
import { YES_MOTION } from '../ui/key-motion';

const { card, mark, markDelay, markFrom, score } = YES_MOTION;

type Move = Readonly<{ delay: number; duration: number; opacity: number; scale: number }>;

const MOVES: Readonly<Record<'mark' | 'score' | 'card', Move>> = Object.freeze({
  mark: { delay: markDelay, duration: mark, opacity: 0, scale: markFrom },
  score: { delay: 0, duration: score, opacity: 0, scale: 1 },
  card: { delay: 0, duration: card, opacity: 0, scale: 1 },
});

export type ArrivesProps = Readonly<{
  as: keyof typeof MOVES;
  /** What is drawn, by name: it arrives when this changes. */
  name: string;
  children: ReactNode;
}>;

export function Arrives({ as, name, children }: ArrivesProps) {
  const still = useReduceMotion();
  const drawn = useRef(name);
  const there = useSharedValue(1);
  const { delay, duration, opacity, scale } = MOVES[as];
  useEffect(() => {
    if (drawn.current === name) return;
    drawn.current = name;
    there.value = still ? 1 : 0;
    there.value = still ? 1 : withDelay(delay, withTiming(1, { duration }));
  }, [delay, duration, name, still, there]);
  const arriving = useAnimatedStyle(() => ({
    opacity: opacity + (1 - opacity) * there.value,
    transform: [{ scale: scale + (1 - scale) * there.value }],
  }));
  return <Animated.View style={arriving}>{children}</Animated.View>;
}
