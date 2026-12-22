// One horizontal stacked bar (a week score split into its parts): each part laid end to end in
// proportion to the most it could be (geometry.ts stackOf), a small gap between two, inside a trough
// (PRD-008), rounded at both ends. A part's shape in the legend and its figure in the row's words say
// what it is, never the colour alone. Drawing only: the row's label reads the figures.

import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { useTokens } from '../styles/theme';
import { ChartBox } from './ChartBox';
import { stackOf } from './geometry';
import { LampDefs, useLampPaint } from './Lamps';
import { partsIn, type LaidPart } from './lamps-model';

const HEIGHT = 14;
const LINE = 1;
const PART_INSET = 1.5;
const OUTLINE = 2;

export type StackPart = Readonly<{ key: string; value: number; colour: string; hollow?: boolean }>;

type DrawnProps = Readonly<{ parts: readonly StackPart[]; most: number; width: number }>;

/** One lit part in its trough: filled, or its outline where nothing but a mark is meant. */
function Part({ part, at }: { readonly part: StackPart; readonly at: LaidPart }) {
  const paint = useLampPaint(part.colour);
  const inset = part.hollow === true ? OUTLINE / 2 : 0;
  const height = HEIGHT - PART_INSET * 2 - inset * 2;
  return (
    <>
      <LampDefs paint={paint} />
      <Rect
        x={at.x + inset}
        y={PART_INSET + inset}
        width={Math.max(at.width - inset * 2, 1)}
        height={height}
        rx={height / 2}
        fill={part.hollow === true ? 'none' : paint.bar}
        stroke={part.hollow === true ? part.colour : undefined}
        strokeWidth={part.hollow === true ? OUTLINE : 0}
      />
    </>
  );
}

function Drawn({ parts, most, width }: DrawnProps) {
  const { colours } = useTokens();
  const trough = useLampPaint(colours.foreground);
  const segments = stackOf(
    parts.map((part) => part.value),
    most,
    width,
  );
  const laid = partsIn(segments, width);
  return (
    <Svg width={width} height={HEIGHT}>
      <LampDefs paint={trough} />
      <Rect
        x={LINE / 2}
        y={LINE / 2}
        width={width - LINE}
        height={HEIGHT - LINE}
        rx={(HEIGHT - LINE) / 2}
        fill={trough.trough}
        stroke={trough.troughLip}
        strokeWidth={LINE}
      />
      {parts.map((part, index) => {
        const at = laid[index];
        return at === undefined || at.width <= 0 ? null : (
          <Part key={part.key} part={part} at={at} />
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
