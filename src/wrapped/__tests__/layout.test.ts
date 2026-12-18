// The picture's measures (layout.ts) over every card it can be asked to draw, square and tall: the
// parts always fit with a gap between them, what leads is right, the figures fit beside the ring,
// nothing is drawn under 11 points, and the preview never grows past the picture's own size. And
// the words read over the glow in every look.

import { describe, expect, it } from 'vitest';

import { dotRingOf } from '../../charts/rings';
import { contrastRatio } from '../../core/web/lib/look-kit/contrast';
import { CONTRAST_PALETTES } from '../../release/__tests__/settings/contrast';
import { AA_TEXT } from '../../styles/contrast';
import { LOOK_ROLES } from '../../styles/tokens';
import { blendOver, readColour } from '../../styles/tokens/colour-read';
import { MIN_TEXT_SIZE } from '../../styles/type';
import { MARK_CONTRAST } from '../../ui/accent';
import type { WrappedCard } from '../card';
import {
  figuresOf,
  gapOf,
  GLOW,
  glowAt,
  layoutOf,
  LEAST_GAP,
  leadOf,
  PICTURE_TYPE,
  PICTURE_WIDTH,
  previewScale,
  type PictureShape,
} from '../layout';

const FULL: WrappedCard = {
  finished: true,
  score: { score: 10, outOf: 14 },
  sessions: { count: 3, days: [true, false, true, false, false, true, false] },
  dryDays: 6,
  crown: true,
  race: [3, null, 10],
  group: 'January, lads',
};
/** A little over the width "Week score" takes at the small size. */
const SCORE_WORDS = 80;
const SHAPES: readonly PictureShape[] = ['square', 'tall'];

/** Every mix of what a card can hold that has something to lead with. */
const CARDS: readonly WrappedCard[] = [FULL.score, null].flatMap((score) =>
  [FULL.sessions, null].flatMap((sessions) =>
    [FULL.dryDays, null].flatMap((dryDays) =>
      [FULL.race, null].flatMap((race) =>
        [true, false].map((crown) => ({ ...FULL, score, sessions, dryDays, race, crown })),
      ),
    ),
  ),
);

describe('the picture’s measures', () => {
  it('fits every card on both shapes, with a gap between its parts', () => {
    const tight = CARDS.filter((card) => leadOf(card) !== null).flatMap((card) =>
      SHAPES.filter((shape) => gapOf(card, shape) < LEAST_GAP).map(
        (shape) => `${shape} ${gapOf(card, shape)} ${JSON.stringify(card)}`,
      ),
    );
    expect(tight).toEqual([]);
  });

  it('leads with the score, then the sessions, then the dry days; the rest are figures', () => {
    expect([leadOf(FULL), figuresOf(FULL)]).toEqual(['score', ['sessions', 'dryDays']]);
    const noScore = { ...FULL, score: null };
    expect([leadOf(noScore), figuresOf(noScore)]).toEqual(['sessions', ['dryDays']]);
    const dryOnly = { ...noScore, sessions: null };
    expect([leadOf(dryOnly), figuresOf(dryOnly)]).toEqual(['dryDays', []]);
    expect(leadOf({ ...dryOnly, dryDays: null })).toBeNull();
  });

  it('leaves the seven days’ dots their room beside the ring on a square', () => {
    for (const card of CARDS.filter((each) => each.score !== null)) {
      const layout = layoutOf(card, 'square');
      const beside = PICTURE_WIDTH - layout.padX * 2 - layout.ring - layout.columnGap;
      expect(layout.dayDot * 7 + layout.dayGap * 6).toBeLessThanOrEqual(beside);
    }
  });

  it('draws no words under 11 points', () => {
    for (const { size, line } of Object.values(PICTURE_TYPE)) {
      expect(size).toBeGreaterThanOrEqual(MIN_TEXT_SIZE);
      expect(line).toBeGreaterThanOrEqual(size);
    }
  });

  it('shrinks to the sheet’s room, and never grows', () => {
    expect(previewScale('square', { width: 270, height: 400 })).toBe(0.75);
    expect(previewScale('tall', { width: 360, height: 320 })).toBe(0.5);
    expect(previewScale('square', { width: 900, height: 900 })).toBe(1);
  });
});

describe('over the glow, in every look, light and dark', () => {
  const groundAt = (tokens: (typeof CONTRAST_PALETTES)[number], strength: number): string => {
    const { session, weekCard } = LOOK_ROLES[tokens.look][tokens.scheme];
    const alpha = Math.round(strength * 255)
      .toString(16)
      .padStart(2, '0');
    const ground = blendOver(`${readColour(session)?.hex}${alpha}`, weekCard);
    if (ground === null) throw new Error(`${session} over ${weekCard} is not read`);
    return ground;
  };
  const weak = (
    strength: number,
    least: number,
    inkOf: (tokens: (typeof CONTRAST_PALETTES)[number]) => string,
  ) =>
    CONTRAST_PALETTES.filter(
      (tokens) => contrastRatio(inkOf(tokens), groundAt(tokens, strength)) < least,
    ).map((tokens) => `${tokens.look} ${tokens.scheme}`);

  it('the title reads at AA in the corner itself', () => {
    expect(weak(GLOW.opacity, AA_TEXT, (tokens) => tokens.colours.foreground)).toEqual([]);
  });

  it('the quiet words beside the ring read at AA', () => {
    // "Week score" on a square, its right end and its top at their nearest to the corner
    const { padX, padY, ring, columnGap } = layoutOf(FULL, 'square');
    const left = padX + ring + columnGap;
    const top = padY + PICTURE_TYPE.title.line + gapOf(FULL, 'square') + PICTURE_TYPE.words.line;
    const strength = glowAt(left + SCORE_WORDS, top);
    expect(weak(strength, AA_TEXT, (tokens) => tokens.colours.mutedForeground)).toEqual([]);
  });

  it('every lit dot of the ring still stands at 3 to 1', () => {
    const lit = (tokens: (typeof CONTRAST_PALETTES)[number]) =>
      LOOK_ROLES[tokens.look][tokens.scheme].dotLit;
    const alone = { ...FULL, crown: false, race: null };
    for (const shape of SHAPES) {
      for (const card of [FULL, alone]) {
        const { padX, padY, ring, title } = layoutOf(card, shape);
        const left = shape === 'square' ? padX : (PICTURE_WIDTH - ring) / 2;
        const top = padY + PICTURE_TYPE[title].line + gapOf(card, shape);
        const strongest = Math.max(
          ...dotRingOf(14, 14, ring).map((dot) => glowAt(left + dot.x, top + dot.y)),
        );
        expect(weak(strongest, MARK_CONTRAST, lit), shape).toEqual([]);
      }
    }
  });
});
