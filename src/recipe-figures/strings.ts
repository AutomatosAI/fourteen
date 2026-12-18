// User-facing copy for a recipe's figure (PRD-005 US-507) and its switch in Settings. The figure is
// the dish's, a portion: it never speaks of the person, what they ate, a target or their body.

export const FIGURES_COPY = Object.freeze({
  /** The one line under a recipe's title. */
  line: (kcal: number, protein: number) =>
    `About ${kcal.toLocaleString('en-GB')} kcal · ${protein.toLocaleString('en-GB')} g protein a portion`,
  /** Small, under it: where the values come from, as their licence asks. */
  credit: 'Food data: wger, Open Food Facts (ODbL)',
  /** Settings: the section and its switch, on until the person turns it off. */
  section: 'Recipes',
  switchTitle: 'Show calories on recipes',
  switchDetail:
    'Shows a dish’s calories and protein a portion, worked out from open food data. Kept on this phone only.',
});
