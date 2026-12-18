// The colour of somebody else's line, bar or dot on a card, pure: the fill their disc has
// (src/ui/avatar-fill.ts), so a name keeps its colour, and, where that fill is too near the card to
// be seen as a mark (Classic's fills are made for words on them), the same fill drawn towards the ink
// until it is 3 to 1. In coarse steps, so two pale fills stay two colours. Drawing only: every figure
// is said.

import { contrastRatio, mixHex } from '../core/web/lib/look-kit/contrast';
import { MARK_CONTRAST } from '../ui/accent';

const STEPS = Object.freeze([0, 0.25, 0.5, 0.75]);

/** The fill, or the first step from it towards `ink` that is seen on `ground`; hex colours. */
export function seenOn(fill: string, ink: string, ground: string): string {
  return (
    STEPS.map((share) => mixHex(fill, ink, share)).find(
      (colour) => contrastRatio(colour, ground) >= MARK_CONTRAST,
    ) ?? ink
  );
}
