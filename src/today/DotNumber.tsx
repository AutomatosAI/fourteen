// A number drawn in the dot numerals (C-Crown, C-08's week score): lit dots in the dot board's lit
// role, the rest in its unlit role, never smaller than the 7 pt pitch. One image to VoiceOver and
// TalkBack, read by its label.

import Svg, { Circle } from 'react-native-svg';

import { useRoles } from '../styles/theme';
import { columnsOf, dotsOf, DOT_PITCH_MIN, GLYPH_ROWS } from './dot-numerals';

/** A lit dot's radius and an unlit one's, as parts of the pitch (C-08: 3.7 and 2.96 at 9). */
const LIT_RADIUS = 0.41;
const UNLIT_RADIUS = 0.33;
const HALF = 0.5;

export type DotNumberProps = {
  readonly value: number;
  readonly accessibilityLabel: string;
  /** The distance from one dot's centre to the next; never under DOT_PITCH_MIN. */
  readonly pitch?: number;
};

export function DotNumber({ value, accessibilityLabel, pitch = DOT_PITCH_MIN }: DotNumberProps) {
  const { dotLit, dotUnlit } = useRoles();
  const step = Math.max(pitch, DOT_PITCH_MIN);
  const width = columnsOf(value) * step;
  const height = GLYPH_ROWS * step;
  return (
    <Svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      {dotsOf(value).map((dot) => (
        <Circle
          key={`${dot.column}-${dot.row}`}
          cx={(dot.column + HALF) * step}
          cy={(dot.row + HALF) * step}
          r={(dot.lit ? LIT_RADIUS : UNLIT_RADIUS) * step}
          fill={dot.lit ? dotLit : dotUnlit}
        />
      ))}
    </Svg>
  );
}
