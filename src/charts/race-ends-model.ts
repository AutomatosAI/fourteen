// Where the end circles of a race's lines sit (PRD-008), pure. RaceEnds.tsx draws them.

import type { Point } from './geometry';
import { spreadEnds } from './lamps-model';

export type RaceEnd = Readonly<{
  key: string;
  initial: string;
  colour: string;
  /** The person's own: its circle is filled. */
  strong: boolean;
}>;

export type PlacedEnd = RaceEnd & Readonly<{ from: Point; y: number }>;

/** Each line that reaches the last point, with where its circle sits; none where they do not fit. */
export function placeEnds(
  ends: readonly RaceEnd[],
  lastPoint: (key: string) => Point | null,
  foot: number,
): readonly PlacedEnd[] {
  const reaching = ends.flatMap((end) => {
    const from = lastPoint(end.key);
    return from === null ? [] : [{ ...end, from }];
  });
  const ys = spreadEnds(
    reaching.map((end) => end.from.y),
    0,
    foot,
  );
  if (ys === null) return [];
  return reaching.map((end, index) => ({ ...end, y: ys[index] ?? end.from.y }));
}
