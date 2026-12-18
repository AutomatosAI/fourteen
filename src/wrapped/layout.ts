// The picture's measures (PRD-004 US-407), pure: a square for a chat and a tall one for a story,
// both 360 points wide (1080 pixels on a phone with three to a point). What leads is the first of
// the score, the sessions and the dry days the card holds; the others are figures beside or under
// it; the crown and the season's line are the strip under them, when there is either. Sizes are
// fixed, not the person's text size: it is a picture, and it must look the same whoever made it
// (PictureText.tsx). `roomLeft` is what is left over top to bottom, shared out as the gaps;
// __tests__/layout.test.ts holds it over the least gap for every card, so nothing is ever cut.

import type { WrappedCard } from './card';

export type PictureShape = 'square' | 'tall';

export const PICTURE_WIDTH = 360;
/** Each size of words on the picture: its size and its line. */
export const PICTURE_TYPE = Object.freeze({
  title: Object.freeze({ size: 26, line: 32 }),
  titleTall: Object.freeze({ size: 34, line: 42 }),
  figure: Object.freeze({ size: 36, line: 40 }),
  words: Object.freeze({ size: 17, line: 22 }),
  small: Object.freeze({ size: 13, line: 17 }),
});
export type PictureType = keyof typeof PICTURE_TYPE;

/** The glow in the top right corner: its strength there, and how far it reaches. */
export const GLOW = Object.freeze({ opacity: 0.22, radius: 306 });

/** The glow's strength at a point of the picture: full in the corner, none past its reach. */
export const glowAt = (x: number, y: number): number =>
  GLOW.opacity * Math.max(1 - Math.hypot(PICTURE_WIDTH - x, y) / GLOW.radius, 0);

/** The least space between two parts, top to bottom. */
export const LEAST_GAP = 8;

export type PictureLayout = Readonly<{
  height: number;
  padX: number;
  padY: number;
  title: PictureType;
  /** The ring of dots, or 0 with no score. */
  ring: number;
  /** The dot numeral's pitch when there is no score to lead with. */
  pitch: number;
  /** A day's dot, and the space to the next. */
  dayDot: number;
  dayGap: number;
  /** The season's line, side to side and top to bottom. */
  raceHeight: number;
  /** Between the ring and the figures beside it (square only). */
  columnGap: number;
}>;

export type Lead = 'score' | 'sessions' | 'dryDays' | null;

export function leadOf(card: WrappedCard): Lead {
  if (card.score !== null) return 'score';
  if (card.sessions !== null) return 'sessions';
  return card.dryDays === null ? null : 'dryDays';
}

export const hasStrip = (card: WrappedCard): boolean => card.crown || card.race !== null;

const SQUARE = Object.freeze({
  height: 360,
  padX: 24,
  padY: 22,
  title: 'title',
  pitch: 15,
  dayDot: 11,
  dayGap: 5,
  raceHeight: 40,
  columnGap: 20,
} as const);

/** A square with the strip leaves a count in dots less room. */
const PITCH_OVER_STRIP = 9;

const TALL = Object.freeze({
  height: 640,
  padX: 30,
  padY: 56,
  title: 'titleTall',
  pitch: 22,
  dayDot: 13,
  dayGap: 6,
  raceHeight: 52,
  columnGap: 0,
} as const);

const RING = Object.freeze({
  square: Object.freeze({ strip: 160, alone: 180 }),
  tall: Object.freeze({ strip: 212, alone: 248 }),
});

export function layoutOf(card: WrappedCard, shape: PictureShape): PictureLayout {
  const strip = hasStrip(card);
  const ring = strip ? RING[shape].strip : RING[shape].alone;
  const measures = shape === 'square' ? SQUARE : TALL;
  return {
    ...measures,
    ring: card.score === null ? 0 : ring,
    pitch: strip && shape === 'square' ? PITCH_OVER_STRIP : measures.pitch,
  };
}

const GLYPH_ROWS = 7;
/** Within one part, between its lines. */
export const LINE_GAP = 6;
/** Between two figures stacked beside the ring. */
export const FIGURE_GAP = 10;

const line = (type: PictureType) => PICTURE_TYPE[type].line;

/** A figure with its word, and the days' dots under the sessions'. */
const figureHeight = (layout: PictureLayout, days: boolean) =>
  line('figure') + (days ? LINE_GAP + layout.dayDot : 0);

/** The figures that are not the lead, in the order they are drawn. */
export function figuresOf(card: WrappedCard): readonly Exclude<Lead, 'score' | null>[] {
  const lead = leadOf(card);
  return (['sessions', 'dryDays'] as const).filter((key) => key !== lead && card[key] !== null);
}

const sum = (values: readonly number[]) => values.reduce((total, each) => total + each, 0);

/** The score's words: "10 of 14", "Week score". */
const scoreWords = line('words') + line('small');

function leadHeight(card: WrappedCard, layout: PictureLayout, shape: PictureShape): number {
  if (card.score === null) {
    const dots = leadOf(card) === 'sessions' ? LINE_GAP * 2 + layout.dayDot : 0;
    return GLYPH_ROWS * layout.pitch + LINE_GAP + line('words') + dots;
  }
  if (shape === 'tall') return layout.ring + LINE_GAP + scoreWords;
  const figures = figuresOf(card);
  const beside = [scoreWords, ...figures.map((key) => figureHeight(layout, key === 'sessions'))];
  return Math.max(layout.ring, sum(beside) + FIGURE_GAP * figures.length);
}

/** Each part's height, top to bottom: the title, the lead, the figures, the strip, the foot. */
export function partsOf(card: WrappedCard, shape: PictureShape): readonly number[] {
  const layout = layoutOf(card, shape);
  const under = card.score !== null && shape === 'square' ? [] : figuresOf(card);
  const figures = under.length === 0 ? [] : [figureHeight(layout, under.includes('sessions'))];
  const strip = hasStrip(card) ? [line('small') + layout.raceHeight] : [];
  return [
    line(layout.title),
    leadHeight(card, layout, shape),
    ...figures,
    ...strip,
    line('words') + line('small'),
  ];
}

/** What one gap between the parts comes to: the room left over, shared evenly. */
export function gapOf(card: WrappedCard, shape: PictureShape): number {
  const { height, padY } = layoutOf(card, shape);
  const parts = partsOf(card, shape);
  return (height - padY * 2 - sum(parts)) / (parts.length - 1);
}

/** How much to shrink the picture for the sheet: to the room there, never over its own size. */
export function previewScale(
  shape: PictureShape,
  room: Readonly<{ width: number; height: number }>,
): number {
  const { height } = shape === 'square' ? SQUARE : TALL;
  return Math.min(room.width / PICTURE_WIDTH, room.height / height, 1);
}
