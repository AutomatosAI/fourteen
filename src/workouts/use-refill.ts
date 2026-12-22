// How full a rest's arc is as the rest begins (PRD-008): from empty to the time left in 240 ms, once,
// as the step comes on screen; full at once for any other step and under Reduce Motion.

import { useEffect, useState } from 'react';

import { useReduceMotion } from '../styles/provider/reduce-motion';
import { KEY_MOTION } from '../ui/key-motion';

export function useRefill(refills: boolean): number {
  const still = useReduceMotion();
  const moves = refills && !still;
  const [filled, setFilled] = useState(moves ? 0 : 1);
  useEffect(() => {
    if (!moves) {
      setFilled(1);
      return undefined;
    }
    let startedAt: number | null = null;
    let frame = 0;
    const fill = (now: number) => {
      startedAt ??= now;
      const share = Math.min((now - startedAt) / KEY_MOTION.restRefill, 1);
      setFilled(share);
      if (share < 1) frame = requestAnimationFrame(fill);
    };
    frame = requestAnimationFrame(fill);
    return () => cancelAnimationFrame(frame);
  }, [moves]);
  return moves ? filled : 1;
}
