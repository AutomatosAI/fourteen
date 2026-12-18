// The one line under a recipe's title (PRD-005 US-507): "About 520 kcal · 38 g protein a portion",
// and under it, small, where the values come from. Drawn only with a figure (use-figures.ts): no
// line, and nothing about why, for a recipe without one. Tokens only.

import { View } from 'react-native';

import type { Recipe } from '../book/content';
import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import { FIGURES_COPY } from './strings';
import { useRecipeFigure } from './use-figures';

export function FigureLine({ recipe }: { readonly recipe: Recipe }) {
  const { spacing } = useTokens();
  const figure = useRecipeFigure(recipe);
  if (figure === null) return null;
  return (
    <View style={{ gap: spacing.space1 }}>
      <Text level={4}>{FIGURES_COPY.line(figure.kcal, figure.protein)}</Text>
      <Text level={5} tone="muted">
        {FIGURES_COPY.credit}
      </Text>
    </View>
  );
}
