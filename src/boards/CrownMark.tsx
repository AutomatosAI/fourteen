// The small crown (C-Crown, small cut, 16 to 28 pt): a band, three points and a ball on each, in
// one colour. Always beside its words ("Holds the crown"), so the mark is drawing only and hidden
// from VoiceOver and TalkBack (US-110: a word as well as the mark).

import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useRoles } from '../styles/theme';

const VIEW_BOX = '0 0 100 100';
const SMALLEST = 16;
const BAND = { x: 14, y: 82, width: 72, height: 11, radius: 5.5 };
const BALL_RADIUS = 9;
const BALLS: readonly (readonly [number, number])[] = [
  [14, 27],
  [50, 17],
  [86, 27],
];
const POINTS = 'M14 76 L14 38 L33 56 L50 30 L67 56 L86 38 L86 76 Z';

export type CrownMarkProps = {
  readonly size?: number;
  /** Another look's crown colour (Settings' look previews); the look on screen's when omitted. */
  readonly colour?: string;
};

export function CrownMark({ size = SMALLEST, colour }: CrownMarkProps) {
  const crown = useRoles().crown;
  const fill = colour ?? crown;
  return (
    <Svg
      width={Math.max(size, SMALLEST)}
      height={Math.max(size, SMALLEST)}
      viewBox={VIEW_BOX}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={POINTS} fill={fill} />
      <Rect
        x={BAND.x}
        y={BAND.y}
        width={BAND.width}
        height={BAND.height}
        rx={BAND.radius}
        fill={fill}
      />
      {BALLS.map(([cx, cy]) => (
        <Circle key={cx} cx={cx} cy={cy} r={BALL_RADIUS} fill={fill} />
      ))}
    </Svg>
  );
}
