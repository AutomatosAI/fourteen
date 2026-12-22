// The lit drawings (PRD-008; lamps-model.ts has their numbers): the fills a drawing's holes, troughs and
// lit parts are painted with, under ids of the drawing's own so two on one screen never share one,
// and the dots of a dot board. SVG only. Drawing only: a count is always said in words as well.

import { useId } from 'react';
import { Circle, Defs, LinearGradient, RadialGradient, Stop } from 'react-native-svg';

import { useRoles, useTokens } from '../styles/theme';
import type { LitPair, Relief } from '../styles/tokens';
import {
  GLOW_FROM,
  GLOW_PART,
  LAMPS,
  TROUGH_ENDS,
  lipOf,
  litPairOf,
  type LampSpec,
} from './lamps-model';

/** What a useId may hold that an SVG reference may not. */
const NOT_IN_AN_ID = /[^a-zA-Z0-9_-]/g;

export type LampPaint = Readonly<{
  id: string;
  spec: LampSpec;
  relief: Relief;
  colour: string;
  pair: LitPair;
  /** References to the fills LampDefs declares. */
  hole: string;
  lip: string;
  trough: string;
  troughLip: string;
  lamp: string;
  bar: string;
  glow: string;
}>;

/** The paints of one drawing whose lit parts are in `colour`. */
export function useLampPaint(colour: string): LampPaint {
  const id = `lamp-${useId().replace(NOT_IN_AN_ID, '')}`;
  const { relief, scheme } = useTokens();
  const roles = useRoles();
  const ref = (name: string) => `url(#${id}-${name})`;
  return {
    id,
    spec: LAMPS[scheme],
    relief,
    colour,
    pair: litPairOf(colour, roles, relief),
    hole: ref('hole'),
    lip: ref('lip'),
    trough: ref('trough'),
    troughLip: ref('trough-lip'),
    lamp: ref('lamp'),
    bar: ref('bar'),
    glow: ref('glow'),
  };
}

/** A fill from the top down between two colours. */
function Down({ id, from, to, ends = 1 }: DownProps) {
  return (
    <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <Stop offset={0} stopColor={from} stopOpacity={1} />
      <Stop offset={ends} stopColor={to} stopOpacity={1} />
    </LinearGradient>
  );
}

type DownProps = Readonly<{ id: string; from: string; to: string; ends?: number }>;

function Lip({ id, colour, stops }: LipProps) {
  return (
    <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      {stops.map(([offset, strength]) => (
        <Stop key={offset} offset={offset} stopColor={colour} stopOpacity={strength} />
      ))}
    </LinearGradient>
  );
}

type LipProps = Readonly<{ id: string; colour: string; stops: LampSpec['lip'] }>;

export function LampDefs({ paint }: { readonly paint: LampPaint }) {
  const { id, relief, spec, pair, colour } = paint;
  return (
    <Defs>
      <Down id={`${id}-hole`} from={relief.holeTop} to={relief.well} ends={spec.holeEnds} />
      <Down id={`${id}-trough`} from={relief.holeTop} to={relief.well} ends={TROUGH_ENDS} />
      <Down id={`${id}-bar`} from={pair.top} to={pair.bottom} />
      <Lip id={`${id}-lip`} colour={relief.edge} stops={spec.lip} />
      <Lip id={`${id}-trough-lip`} colour={relief.edge} stops={spec.troughLip} />
      <RadialGradient id={`${id}-lamp`} cx="50%" cy="32%" fx="50%" fy="32%" r="70%">
        <Stop offset={0} stopColor={pair.top} stopOpacity={1} />
        <Stop offset={1} stopColor={pair.bottom} stopOpacity={1} />
      </RadialGradient>
      <RadialGradient id={`${id}-glow`} cx="50%" cy="50%" fx="50%" fy="50%" r="50%">
        <Stop offset={GLOW_FROM} stopColor={colour} stopOpacity={spec.dotGlow} />
        <Stop offset={1} stopColor={colour} stopOpacity={0} />
      </RadialGradient>
    </Defs>
  );
}

export type DrawnDot = Readonly<{ x: number; y: number; r: number; lit: boolean }>;

/** A dot board's dots: every glow under every dot, so a glow never dims a lamp beside it. */
export function LampDots({
  dots,
  paint,
}: {
  readonly dots: readonly DrawnDot[];
  readonly paint: LampPaint;
}) {
  return (
    <>
      {dots.map((dot, index) =>
        dot.lit ? (
          <Circle key={index} cx={dot.x} cy={dot.y} r={dot.r * GLOW_PART} fill={paint.glow} />
        ) : null,
      )}
      {dots.map((dot, index) =>
        dot.lit ? (
          <Circle key={index} cx={dot.x} cy={dot.y} r={dot.r} fill={paint.lamp} />
        ) : (
          <Circle
            key={index}
            cx={dot.x}
            cy={dot.y}
            r={dot.r}
            fill={paint.hole}
            stroke={paint.lip}
            strokeWidth={lipOf(dot.r)}
          />
        ),
      )}
    </>
  );
}
