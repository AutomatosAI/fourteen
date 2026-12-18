// The soft fill under a line: the line's own colour at the top of the plot, fading to clear at the
// axis. Drawing only: it says nothing the line and the chart's words do not. The gradient's id is
// this drawing's own, so two charts on one screen never share one.

import { useId } from 'react';
import { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

const TOP_OPACITY = 0.32;
/** What a useId may hold that an SVG reference may not. */
const NOT_IN_AN_ID = /[^a-zA-Z0-9_-]/g;

export type SoftFillProps = Readonly<{
  /** The area (geometry.ts areaPath); nothing is drawn for an empty one. */
  d: string;
  colour: string;
  /** The y the colour is strongest at, and the y it is clear at. */
  from: number;
  to: number;
}>;

export function SoftFill({ d, colour, from, to }: SoftFillProps) {
  const id = `fill-${useId().replace(NOT_IN_AN_ID, '')}`;
  if (d === '') return null;
  return (
    <>
      <Defs>
        <LinearGradient id={id} x1={0} x2={0} y1={from} y2={to} gradientUnits="userSpaceOnUse">
          <Stop offset={0} stopColor={colour} stopOpacity={TOP_OPACITY} />
          <Stop offset={1} stopColor={colour} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={d} fill={`url(#${id})`} />
    </>
  );
}
