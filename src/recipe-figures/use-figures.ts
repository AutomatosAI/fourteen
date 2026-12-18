// A recipe's figure wired to the phone (PRD-005 US-507): the switch in the encrypted store, and the
// figure asked once per recipe and kept with the query cache (it is about no person). Nothing waits
// on it and nothing is said when it fails: an older server, a phone offline and a recipe with no
// foods all look as a recipe did before. Tests never import this file: they test figures.ts and
// switch.ts.

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import type { Recipe } from '../book/content';
import { keptEntry, useKept } from '../lib/use-kept';
import { askFigure } from './api';
import { figureAskOf, figureKeyOf } from './figures';
import type { Figure } from './schemas';
import { FIGURES_ON, SHOW_FIGURES_STORAGE_KEY, ShowFiguresSchema } from './switch';

export const showFiguresEntry = keptEntry(SHOW_FIGURES_STORAGE_KEY, ShowFiguresSchema, FIGURES_ON);

export function useShowFigures(): boolean {
  return useKept(showFiguresEntry).on;
}

export function setShowFigures(on: boolean): void {
  showFiguresEntry.set({ on });
}

/** The recipe's figure: null while it is read, when it has none, or with the switch off. */
export function useRecipeFigure(recipe: Recipe): Figure | null {
  const client = useApiClient();
  const shown = useShowFigures();
  const ask = useMemo(() => figureAskOf(recipe), [recipe]);
  const { data } = useQuery({
    queryKey: queryKeys.recipeFigure(ask === null ? [] : figureKeyOf(ask)),
    queryFn: () => (ask === null ? null : askFigure(client, ask)),
    enabled: shown && ask !== null,
    staleTime: Infinity,
  });
  return shown && ask !== null ? (data ?? null) : null;
}
