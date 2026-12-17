// One horizontal stacked bar (a week score split into its parts): each part laid end to end in
// proportion to the most it could be (geometry.ts stackOf), on a track of the dot board's unlit
// colour, rounded at both ends. A part's shape in the legend and its figure in the row's words say
// what it is, never the colour alone. Drawing only: the row's label reads the figures.

import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { useRoles } from '../styles/theme';
import { ChartBox } from './ChartBox';
import { stackOf } from './geometry';

const HEIGHT = 12;
const RADIUS = HEIGHT / 2;

export type StackPart = Readonly<{ key: string; value: number; colour: string; hollow?: boolean }>;

function Drawn({
  parts,
  most,
  width,
}: {
  readonly parts: readonly StackPart[];
  readonly most: number;
  readonly width: number;
}) {
  const { dotUnlit } = useRoles();
  const laid = stackOf(
    parts.map((part) => part.value),
    most,
    width,
  );
  return (
    <Svg width={width} height={HEIGHT}>
      <Rect x={0} y={0} width={width} height={HEIGHT} rx={RADIUS} fill={dotUnlit} />
      {parts.map((part, index) => {
        const segment = laid[index];
        if (segment === undefined || segment.length <= 0) return null;
        return (
          <Rect
            key={part.key}
            x={segment.start + (part.hollow === true ? 1 : 0)}
            y={part.hollow === true ? 1 : 0}
            width={Math.max(segment.length - (part.hollow === true ? 2 : 0), 1)}
            height={HEIGHT - (part.hollow === true ? 2 : 0)}
            rx={RADIUS}
            fill={part.hollow === true ? 'none' : part.colour}
            stroke={part.hollow === true ? part.colour : undefined}
            strokeWidth={part.hollow === true ? 2 : 0}
          />
        );
      })}
    </Svg>
  );
}

export function StackBar({
  parts,
  most,
}: {
  readonly parts: readonly StackPart[];
  readonly most: number;
}) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <ChartBox height={HEIGHT}>
        {(width) => <Drawn parts={parts} most={most} width={width} />}
      </ChartBox>
    </View>
  );
}
