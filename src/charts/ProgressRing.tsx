// A progress ring: a track in the dot board's unlit colour and the part done over it, round from
// the top, with whatever is handed in as its middle (a count). Drawing only: what it shows is said
// by the words the caller puts beside it and reads out, never by the colour or the ring alone. No
// animation, so reduced motion is always kept. Colours come from the caller, from the tokens.

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { LampDefs, useLampPaint } from './Lamps';
import { arcPath, ringOf } from './rings';
import { useFirstSeen } from './use-first-seen';

export type ProgressRingProps = Readonly<{
  /** 0 to 1 (rings.ts shareOf). */
  share: number;
  size: number;
  stroke: number;
  colour: string;
  /** What the ring counts, by a name of its own: it fills the first time that is seen. */
  name: string;
  children?: ReactNode;
}>;

/** The groove's lip each side of it, and how much wider than the arc its glow is. */
const LIP = 0.8;
const GLOW_WIDER = 5;

export function ProgressRing({ share, size, stroke, colour, name, children }: ProgressRingProps) {
  const paint = useLampPaint(colour);
  const { ref, filled } = useFirstSeen(`ring-${name}`);
  const ring = ringOf(size, stroke, share);
  const round = { cx: ring.centre, cy: ring.centre, r: ring.radius, fill: 'none' } as const;
  const arc = arcPath(ring.centre, ring.radius, share * filled);
  const room = Math.ceil(GLOW_WIDER / 2);
  const whole = size + room * 2;
  return (
    <View ref={ref} collapsable={false} style={[styles.box, { width: size, height: size }]}>
      <Svg
        width={whole}
        height={whole}
        viewBox={`${-room} ${-room} ${whole} ${whole}`}
        style={[styles.ring, { left: -room, top: -room }]}
      >
        <LampDefs paint={paint} />
        <Circle {...round} stroke={paint.troughLip} strokeWidth={stroke} />
        <Circle {...round} stroke={paint.trough} strokeWidth={stroke - LIP * 2} />
        {arc === '' ? null : (
          <>
            <Path
              d={arc}
              fill="none"
              stroke={colour}
              strokeOpacity={paint.spec.arcGlow}
              strokeWidth={stroke + GLOW_WIDER}
              strokeLinecap="round"
            />
            <Path
              d={arc}
              fill="none"
              stroke={paint.bar}
              strokeWidth={stroke - LIP * 2}
              strokeLinecap="round"
            />
          </>
        )}
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute' },
});
