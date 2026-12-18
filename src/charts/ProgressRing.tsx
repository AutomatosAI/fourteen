// A progress ring: a track in the dot board's unlit colour and the part done over it, round from
// the top, with whatever is handed in as its middle (a count). Drawing only: what it shows is said
// by the words the caller puts beside it and reads out, never by the colour or the ring alone. No
// animation, so reduced motion is always kept. Colours come from the caller, from the tokens.

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useRoles } from '../styles/theme';
import { ringOf } from './rings';

export type ProgressRingProps = Readonly<{
  /** 0 to 1 (rings.ts shareOf). */
  share: number;
  size: number;
  stroke: number;
  colour: string;
  children?: ReactNode;
}>;

export function ProgressRing({ share, size, stroke, colour, children }: ProgressRingProps) {
  const { dotUnlit } = useRoles();
  const ring = ringOf(size, stroke, share);
  const round = { cx: ring.centre, cy: ring.centre, r: ring.radius, fill: 'none' } as const;
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle {...round} stroke={dotUnlit} strokeWidth={stroke} />
        {ring.drawn <= 0 ? null : (
          <Circle
            {...round}
            stroke={colour}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={[ring.drawn, ring.around]}
            transform={`rotate(-90 ${ring.centre} ${ring.centre})`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
