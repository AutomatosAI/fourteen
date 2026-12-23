// One night's dinner (PRD-004 US-404; /coaches/dinners/{day}?week={Monday}), on Coaches's stack: the
// night, the recipe laid out as any recipe is (src/book/ContentView.tsx: the allergy line, what it
// needs, the method), under the drawn plate of a recipe with no picture, and whose leftovers it uses. From the dinners kept it saves to the person's
// book, and its page there shares it with a group: nothing else of the dinners ever leaves the
// person. A recipe already in the book opens it. From the draft it is only to read. Saved with no
// author named: Chef's receipt is for the dinners, not for one recipe of them (docs/api.md).

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import type { Recipe } from '../book/content';
import { ContentView } from '../book/ContentView';
import { itemPath } from '../book/item-path';
import { RecipeHero } from '../book/pictures/RecipeHero';
import { bookRefusalWords } from '../book/refusals';
import { ASK_COPY, BOOK_COPY } from '../book/strings';
import { useBook, useKeep } from '../book/use-book';
import { COACH_NAME } from '../coaches/strings';
import { useOneAtATime } from '../lib/one-at-a-time';
import { routes } from '../navigation/routes';
import { useGoBack } from '../navigation/use-go-back';
import { useTokens } from '../styles/theme';
import {
  Button,
  EmptyState,
  ErrorState,
  Header,
  LoadingState,
  Screen,
  Text,
  useToast,
} from '../ui';
import { dinnerOn, type Dinner, type Dinners, type Night } from './content';
import { dinnersPath } from './paths';
import { savedAs } from './saved';
import type { KeptDinners } from './schemas';
import { DINNERS_COPY } from './strings';
import { useDinners } from './use-dinners';
import { useUndecided } from './use-planner';
import { nightName } from './week';

/** A group's dinner saves the same way (src/group-dinners). */
export function SaveToBook({ recipe }: { readonly recipe: Recipe }) {
  const router = useRouter();
  const toast = useToast();
  const once = useOneAtATime();
  const keep = useKeep();
  const { spacing } = useTokens();
  const mine = savedAs(recipe, useBook().data);
  if (mine !== null) {
    return (
      <Button
        label={DINNERS_COPY.openInBook}
        variant="outline"
        onPress={() => router.push(itemPath(mine))}
        fullWidth
      />
    );
  }
  const save = () =>
    once((settled) =>
      keep.mutate(
        { content: recipe, by: null },
        {
          onSuccess: () => toast.show(ASK_COPY.saved('recipe')),
          onError: (error) => toast.show(bookRefusalWords(error)),
          onSettled: settled,
        },
      ),
    );
  return (
    <View style={{ gap: spacing.space2 }}>
      <Button
        label={DINNERS_COPY.save}
        variant="outline"
        onPress={save}
        busy={keep.isPending}
        fullWidth
      />
      <Text level={5} tone="muted">
        {DINNERS_COPY.saveHint}
      </Text>
    </View>
  );
}

function Body({ week, dinner, draft }: Readonly<{ week: string; dinner: Dinner; draft: boolean }>) {
  const { spacing } = useTokens();
  const { recipe, leftoversFrom } = dinner;
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <RecipeHero picture={null} />
      <View style={{ gap: spacing.space1 }}>
        <Text variant="eyebrow" tone="muted">
          {nightName(week, dinner.day)}
        </Text>
        <Text variant="title" level={2} accessibilityRole="header">
          {recipe.title}
        </Text>
        <Text level={5} tone="subtle">
          {BOOK_COPY.writtenByAi(COACH_NAME.chef)}
        </Text>
        {leftoversFrom === null ? null : (
          <Text level={4}>{DINNERS_COPY.leftovers(nightName(week, leftoversFrom))}</Text>
        )}
      </View>
      <ContentView content={recipe} />
      {draft ? null : <SaveToBook recipe={recipe} />}
    </View>
  );
}

export type DinnerScreenProps = Readonly<{
  week: string | null;
  night: Night | null;
  /** The draft's dinner, not the one kept. */
  draft: boolean;
}>;

/** The night's dinner, from the draft on the phone or from the dinners kept. */
function useDinnerOf(week: string, night: Night | null, draft: boolean) {
  const kept = useDinners(week);
  const undecided = useUndecided(week).draft;
  const dinners = draft ? undecided?.content : keptContent(kept.data);
  return {
    kept,
    dinner: dinners == null || night === null ? null : dinnerOn(dinners, night),
    waiting: !draft && kept.data === undefined,
  };
}

function keptContent(kept: KeptDinners | undefined): Dinners | null {
  return kept?.kind === 'kept' ? kept.content : null;
}

function NotThere({ onBack }: { readonly onBack: () => void }) {
  return (
    <EmptyState
      title={DINNERS_COPY.notFound}
      action={{ label: DINNERS_COPY.back, onPress: onBack }}
    />
  );
}

function Found({ week, night, draft }: DinnerScreenProps & Readonly<{ week: string }>) {
  const back = dinnersPath(week);
  const goBack = useGoBack(back);
  const { kept, dinner, waiting } = useDinnerOf(week, night, draft);
  const other = !waiting ? (
    <NotThere onBack={goBack} />
  ) : kept.isError ? (
    <ErrorState error={kept.error} onRetry={() => void kept.refetch()} />
  ) : (
    <LoadingState label={DINNERS_COPY.loading} />
  );
  return (
    <Screen scroll>
      <Header title={dinner?.recipe.title ?? ''} backFallback={back} />
      {dinner === null ? other : <Body week={week} dinner={dinner} draft={draft} />}
    </Screen>
  );
}

export function DinnerScreen(props: DinnerScreenProps) {
  const goBack = useGoBack(routes.dinners);
  if (props.week !== null) return <Found {...props} week={props.week} />;
  return (
    <Screen scroll>
      <Header title="" backFallback={routes.dinners} />
      <NotThere onBack={goBack} />
    </Screen>
  );
}
