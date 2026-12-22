// A day's mark (PRD-008), on the week by day and the week as a strip: a lamp (dry, trained), a lit
// square (a session), a ring or a dashed ring round a hole (had a drink, to come, planned), a lamp
// in a ring (several), or a small hole (nothing). Each differs by its shape, never only its colour.
// Drawing only: the strip and the grid say every day in words.

import Svg, { Circle, Rect } from 'react-native-svg';

import { LampDefs, LampDots, useLampPaint } from './Lamps';
import { GLOW_PART } from './lamps-model';

export const DAY_MARK = 20;
const HALF = DAY_MARK / 2;
/** The room the glow takes round the mark. */
const ROOM = Math.ceil(HALF * (GLOW_PART - 1));
const RING = 2;
const DASH = [4, 3.2];
const SMALL_HOLE = 3;
const LAMP_IN_RING = 5;
const SQUARE = Object.freeze({ size: 14, corner: 4, glow: 19, glowCorner: 6 });

export type DayMarkKind = 'lamp' | 'square' | 'ring' | 'dashed' | 'lampInRing' | 'hole';

export type DayMarkProps = Readonly<{
  kind: DayMarkKind;
  /** The mark's colour: a lamp's, a square's, or its ring's. */
  colour: string;
}>;

const middle = { cx: HALF, cy: HALF } as const;

function Square({ paint }: { readonly paint: ReturnType<typeof useLampPaint> }) {
  const at = (size: number) => ({ x: HALF - size / 2, y: HALF - size / 2 });
  return (
    <>
      <Rect
        {...at(SQUARE.glow)}
        width={SQUARE.glow}
        height={SQUARE.glow}
        rx={SQUARE.glowCorner}
        fill={paint.colour}
        fillOpacity={paint.spec.barGlow}
      />
      <Rect
        {...at(SQUARE.size)}
        width={SQUARE.size}
        height={SQUARE.size}
        rx={SQUARE.corner}
        fill={paint.bar}
      />
    </>
  );
}

function Ringed({ kind, paint }: DayMarkProps & { readonly paint: RingPaint }) {
  return (
    <Circle
      {...middle}
      r={HALF - RING / 2}
      fill={paint.hole}
      stroke={paint.colour}
      strokeWidth={RING}
      strokeDasharray={kind === 'dashed' ? DASH : undefined}
    />
  );
}

type RingPaint = ReturnType<typeof useLampPaint>;

export function DayMark({ kind, colour }: DayMarkProps) {
  const paint = useLampPaint(colour);
  const size = DAY_MARK + ROOM * 2;
  const dot = (r: number, lit: boolean) => [{ x: HALF, y: HALF, r, lit }];
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`${-ROOM} ${-ROOM} ${size} ${size}`}
      style={{ margin: -ROOM }}
      pointerEvents="none"
    >
      <LampDefs paint={paint} />
      {kind === 'lamp' ? <LampDots dots={dot(HALF, true)} paint={paint} /> : null}
      {kind === 'square' ? <Square paint={paint} /> : null}
      {kind === 'hole' ? <LampDots dots={dot(SMALL_HOLE, false)} paint={paint} /> : null}
      {kind === 'ring' || kind === 'dashed' || kind === 'lampInRing' ? (
        <Ringed kind={kind} colour={colour} paint={paint} />
      ) : null}
      {kind === 'lampInRing' ? <LampDots dots={dot(LAMP_IN_RING, true)} paint={paint} /> : null}
    </Svg>
  );
}
