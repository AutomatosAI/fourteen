// User-facing copy for a recipe's figure (PRD-005 US-507) and its switch in Settings. The figure is
// the dish's, a portion: it never speaks of the person, what they ate, a target or their body.

import { deviceWord } from '../layout/device';

const CREDIT = 'Food data: wger, Open Food Facts (ODbL)';

export const FIGURES_COPY = Object.freeze({
  /** The one line under a recipe's title. */
  line: (kcal: number, protein: number) =>
    `About ${kcal.toLocaleString('en-GB')} kcal · ${protein.toLocaleString('en-GB')} g protein a portion`,
  /** On a row of a list (the recipe library), which says once under it whose figure it is. */
  short: (kcal: number, protein: number) =>
    `${kcal.toLocaleString('en-GB')} kcal · ${protein.toLocaleString('en-GB')} g protein`,
  /** Small, under it: where the values come from, as their licence asks. */
  credit: CREDIT,
  underList: `Calories and protein are a rough figure for one portion. ${CREDIT}`,
  /** Settings: the section and its switch, on until the person turns it off. */
  section: 'Recipes',
  switchTitle: 'Show calories on recipes',
  switchDetail: `Shows a dish’s calories and protein a portion, worked out from open food data. Kept on this ${deviceWord()} only.`,
});
