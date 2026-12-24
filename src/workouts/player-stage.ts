// The player on more room than a phone's (the iPad standard; PRD-009 US-906): made to be read from
// across a room. The dial, the count and the move's name grow, and when wide the move's picture and
// steps stand beside them. On a phone's width every answer is the phone's own (dial-model.ts). Pure.

import { READING_MOST } from '../layout/measures';
import { widthClass } from '../layout/width';
import { PLAYER_TITLES } from '../styles/fourteen-type';
import { isLargeText } from '../ui/large-text';
import { PLAYER_SIZES, playerSizeFor, type PlayerSize } from './dial-model';

/** The dial and the face for reps as drawn at 330 pt, which every larger one is scaled from. */
const DRAWN = PLAYER_SIZES.large;
const SMALLEST_DISC = PLAYER_SIZES.small.dial.disc;
const LARGEST_DISC = 520;
/** The part of the window's height the dial may take: the rest is the words and the keys. */
const TALL_SHARE = 0.42;
const BESIDE_SHARE = 0.5;
/** The screen's sides, and the room between the two halves. */
const EDGE = 16;
/** The widest the two halves are drawn together. */
export const BESIDE_MOST = 1200;
/** The move's name across a room, over the phone's large one. */
const ROOM_TITLE_GROWTH = 1.4;

export const ROOM_TITLE = Object.freeze({
  ...PLAYER_TITLES.large,
  fontSize: Math.round((PLAYER_TITLES.large.fontSize ?? 0) * ROOM_TITLE_GROWTH),
  lineHeight: Math.round((PLAYER_TITLES.large.lineHeight ?? 0) * ROOM_TITLE_GROWTH),
});

/** A dial and a face for reps as wide as `disc`, each part in the proportion it was drawn. */
export function dialFor(disc: number): PlayerSize {
  const scale = disc / DRAWN.dial.disc;
  const grown = (value: number) => Math.round(value * scale);
  return Object.freeze({
    dial: {
      disc,
      face: grown(DRAWN.dial.face),
      pitch: grown(DRAWN.dial.pitch),
      inset: grown(DRAWN.dial.inset),
      radius: grown(DRAWN.dial.radius),
      arc: grown(DRAWN.dial.arc),
    },
    reps: {
      box: grown(DRAWN.reps.box),
      face: grown(DRAWN.reps.face),
      pitch: grown(DRAWN.reps.pitch),
    },
  });
}

export type PlayerStage = Readonly<{
  /** A phone's screen; one tall column; or the picture and steps beside the rest. */
  layout: 'phone' | 'tall' | 'beside';
  size: PlayerSize;
  title: typeof ROOM_TITLE | (typeof PLAYER_TITLES)['large' | 'small'];
  /** The widest the step is drawn; null for the screen's width. */
  most: number | null;
}>;

export type StageWindow = Readonly<{ width: number; height: number; fontScale: number }>;

function phoneStage(window: StageWindow): PlayerStage {
  const size = playerSizeFor(window);
  return { layout: 'phone', size: PLAYER_SIZES[size], title: PLAYER_TITLES[size], most: null };
}

export function playerStage(window: StageWindow): PlayerStage {
  const room = widthClass(window.width);
  if (room === 'compact') return phoneStage(window);
  // at the largest text sizes the words need the whole width
  const large = isLargeText(window.fontScale);
  const beside = room === 'wide' && !large;
  const column = beside
    ? (Math.min(BESIDE_MOST, window.width) - EDGE * 3) / 2
    : Math.min(READING_MOST, window.width) - EDGE * 2;
  const tall = window.height * (beside ? BESIDE_SHARE : TALL_SHARE);
  const fits = Math.round(Math.min(column, tall, LARGEST_DISC));
  return Object.freeze({
    layout: beside ? 'beside' : 'tall',
    size: dialFor(Math.max(SMALLEST_DISC, fits)),
    title: large ? PLAYER_TITLES.large : ROOM_TITLE,
    most: beside ? BESIDE_MOST : READING_MOST,
  });
}
