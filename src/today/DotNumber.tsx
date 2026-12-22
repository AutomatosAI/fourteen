// A number in the dot board's digits (C-08, C-Crown; PRD-008): an unlit dot is a hole whose lower lip
// catches the light, a lit one a lamp that glows (src/charts/Lamps.tsx). One image to VoiceOver and
// TalkBack, read by its label; for numbers 49 pt tall and up (dot-numerals.ts).

import { memo } from 'react';
import Svg from 'react-native-svg';

import { LampDefs, LampDots, useLampPaint } from '../charts/Lamps';
import { HOLE_PART, LAMP_PART, glowRoom } from '../charts/lamps-model';
import { useRoles } from '../styles/theme';
import { columnsOf, dotsOf, DOT_PITCH_MIN, GLYPH_ROWS } from './dot-numerals';

const HALF = 0.5;

export type DotNumberProps = {
  readonly value: number;
  readonly accessibilityLabel: string;
  /** The distance from one dot's centre to the next; never under DOT_PITCH_MIN. */
  readonly pitch?: number;
};

/** Kept while its figure is the same: a running clock asks for it four times a second. */
export const DotNumber = memo(function DotNumber({
  value,
  accessibilityLabel,
  pitch = DOT_PITCH_MIN,
}: DotNumberProps) {
  const paint = useLampPaint(useRoles().dotLit);
  const step = Math.max(pitch, DOT_PITCH_MIN);
  const width = columnsOf(value) * step;
  const height = GLYPH_ROWS * step;
  // the glow falls outside the digits: the drawing is that much larger and takes no more room
  const room = glowRoom(step);
  const dots = dotsOf(value).map((dot) => ({
    x: (dot.column + HALF) * step,
    y: (dot.row + HALF) * step,
    r: (dot.lit ? LAMP_PART : HOLE_PART) * step,
    lit: dot.lit,
  }));
  return (
    <Svg
      width={width + room * 2}
      height={height + room * 2}
      viewBox={`${-room} ${-room} ${width + room * 2} ${height + room * 2}`}
      style={{ margin: -room }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      <LampDefs paint={paint} />
      <LampDots dots={dots} paint={paint} />
    </Svg>
  );
});
