// The watch's colours (paint.ts, src/styles/tokens/watch.ts): what the frames were drawn with, worked
// out from the app's own tokens, so a change to a look that would part the two fails here. Words at AA
// on what they are drawn on, lines and drawings at 3 to 1 on black, the wrist down included.

import { describe, expect, it } from 'vitest';

import { contrastRatio } from '../../../core/web/lib/look-kit/contrast';
import { AA_TEXT } from '../../contrast';
import { LOOK_IDS } from '../looks';
import { WATCH_INK } from '../watch';
import { MARK_CONTRAST } from '../../../ui/accent';
import { WATCH_PAINT } from '../../../watch/look/paint';

const DRAWN = {
  'night-match': ['#FF6A2B', '#FF976B', '#9E421B', '#FFC83D'],
  'racing-green': ['#FF7A33', '#FFA270', '#9E4C20', '#FFCB47'],
  'late-licence': ['#FF6F3C', '#FF9A76', '#9E4525', '#FFC94A'],
  classic: ['#FF5F1F', '#FF8F62', '#9E3B13', '#FF5F1F'],
} as const;

const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

describe('the watch’s colours', () => {
  it('are the ones it was drawn with, in every look', () => {
    expect(Object.keys(WATCH_PAINT).sort()).toEqual(Object.keys(DRAWN).sort());
    for (const look of LOOK_IDS) {
      const made = Object.values(WATCH_PAINT[look]).flatMap(channels);
      const drawn = DRAWN[look].flatMap(channels);
      expect(made).toHaveLength(drawn.length);
      // one step of 255 is the drawing tool's own rounding
      made.forEach((value, at) =>
        expect(Math.abs(value - (drawn[at] ?? NaN)), `${look} ${at}`).toBeLessThanOrEqual(1),
      );
    }
  });

  it('words read on the accent and on black, the wrist down included', () => {
    const { ground, onAccent, full, quiet, secondButton, row, downFull, downQuiet } = WATCH_INK;
    const words: readonly (readonly [string, string])[] = [
      ...LOOK_IDS.map((look) => [onAccent, WATCH_PAINT[look].accent] as const),
      [full, ground],
      [quiet, ground],
      [full, secondButton],
      [full, row],
      [quiet, row],
      [downFull, ground],
      [downQuiet, ground],
    ];
    for (const [ink, on] of words) {
      expect(contrastRatio(ink, on), `${ink} on ${on}`).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it('lamps, lines and the crown stand out from black', () => {
    const { ground, unlitLine, downLine } = WATCH_INK;
    const marks = LOOK_IDS.flatMap((look) => {
      const { accent, accentDown, crown } = WATCH_PAINT[look];
      return [accent, accentDown, crown];
    });
    for (const mark of [...marks, unlitLine, downLine]) {
      expect(contrastRatio(mark, ground), mark).toBeGreaterThanOrEqual(MARK_CONTRAST);
    }
  });
});
