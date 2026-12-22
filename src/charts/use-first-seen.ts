// How full to draw a bar or a ring right now (first-seen.ts): empty until it first comes on screen,
// then filling once; full at once under Reduce Motion, on every later sight, and wherever the phone
// cannot say where the drawing is, so a figure is never left undrawn.

import { useEffect, useRef, useState } from 'react';
import { Dimensions, type View } from 'react-native';

import { useReduceMotion } from '../styles/provider/reduce-motion';
import { filledAfter, markSeen, onScreen, wasSeen } from './first-seen';

/** How often a drawing still off screen looks again. */
const LOOK_EVERY_MS = 300;

export function useFirstSeen(name: string) {
  const ref = useRef<View>(null);
  const still = useReduceMotion();
  const [filled, setFilled] = useState(() => (wasSeen(name) ? 1 : 0));
  useEffect(() => {
    if (still || wasSeen(name)) {
      setFilled(1);
      return undefined;
    }
    let frame: number | null = null;
    let startedAt: number | null = null;
    const fill = (now: number) => {
      startedAt ??= now;
      const share = filledAfter(now - startedAt);
      setFilled(share);
      frame = share < 1 ? requestAnimationFrame(fill) : null;
    };
    const begin = () => {
      clearInterval(look);
      markSeen(name);
      frame = requestAnimationFrame(fill);
    };
    const check = () => {
      // another drawing of the same figure was seen first, on another place: this one is just full
      if (wasSeen(name)) {
        clearInterval(look);
        setFilled(1);
        return;
      }
      if (ref.current === null) return;
      ref.current.measureInWindow((_x, y, _width, height) => {
        if (!wasSeen(name) && onScreen({ y, height }, Dimensions.get('window').height)) begin();
      });
    };
    const look = setInterval(check, LOOK_EVERY_MS);
    check();
    return () => {
      clearInterval(look);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [name, still]);
  return { ref, filled: still ? 1 : filled };
}
