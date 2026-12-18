// Which recipes may show a figure (PRD-005 US-507), and what is asked for it. A recipe shows one only
// when every ingredient with an amount carries the catalogue's food: one amount without a food, or a
// recipe with no food at all, asks nothing and shows nothing, and nothing says why. The ask is the
// recipe's foods in its own order, so the same recipe is the same ask (and the same cached figure)
// wherever it is shown. Pure.

import type { Food, Recipe } from '../book/content';

/** As many foods as a recipe has ingredients (docs/api.md, A recipe's figure). */
export const FOODS_MOST = 25;

export type FigureAsk = Readonly<{ serves: number; foods: readonly Food[] }>;

/** What to ask for this recipe's figure, or null when it has none to show. */
export function figureAskOf(recipe: Recipe): FigureAsk | null {
  const amounts = recipe.ingredients.filter((each) => each.amount !== null);
  if (amounts.some((each) => each.food === null || each.food === undefined)) return null;
  const foods = recipe.ingredients.flatMap((each) =>
    each.food === null || each.food === undefined
      ? []
      : [{ id: each.food.id, grams: each.food.grams }],
  );
  if (foods.length === 0 || foods.length > FOODS_MOST) return null;
  return { serves: recipe.serves, foods };
}

/** The ask as a query key's segments: the portions, then each food as `id:grams`. */
export function figureKeyOf(ask: FigureAsk): readonly string[] {
  return [String(ask.serves), ...ask.foods.map((food) => `${food.id}:${food.grams}`)];
}
