// One workout or recipe (PRD-002 US-204, US-205; /coaches/book/{id}), on Coaches's stack: its
// title, who wrote it (a coach's carries the AI caption), the content (ContentView.tsx), then its
// one main action, Start, for a workout, and what else it offers (ItemActions.tsx). One that comes
// with the app is always here; one from the book while the book is read, else loading, the error
// with Try again, or that it is no longer in the book.

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { COACH_NAME } from '../coaches/strings';
import { routes } from '../navigation/routes';
import { useGoBack } from '../navigation/use-go-back';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Button, EmptyState, ErrorState, Header, LoadingState, Screen, Text } from '../ui';
import { startWorkout } from '../workouts/use-player';
import { ContentView } from './ContentView';
import { byOf, checkInTypeOf, contentOf, findItem, idOf, type Found } from './item';
import { ItemActions } from './ItemActions';
import { BOOK_COPY, ITEM_COPY } from './strings';
import { useBook } from './use-book';

function whoWrote(found: Found): string | null {
  const by = byOf(found);
  if (by === 'trainer' || by === 'chef') return BOOK_COPY.writtenByAi(COACH_NAME[by]);
  if (by === 'app') return BOOK_COPY.fromApp;
  return null;
}

function addedLine(found: Found): string | null {
  if (found.kind === 'app' || !found.item.shared || found.item.addedBy === null) return null;
  return found.item.addedBy.you
    ? BOOK_COPY.addedByYou
    : BOOK_COPY.addedBy(found.item.addedBy.displayName);
}

function Body({ found }: { readonly found: Found }) {
  const router = useRouter();
  const { spacing } = useTokens();
  const group = useMe().data?.group ?? null;
  const content = contentOf(found);
  const goBack = useGoBack(content.kind === 'workout' ? routes.workouts : routes.recipes);
  const lines = [whoWrote(found), addedLine(found)].filter((line): line is string => line !== null);
  const start = () => {
    if (content.kind !== 'workout') return;
    startWorkout({ itemId: idOf(found), type: checkInTypeOf(content), workout: content });
    router.push(routes.workoutPlayer);
  };
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <Text variant="title" level={2} accessibilityRole="header">
        {content.title}
      </Text>
      {lines.map((line) => (
        <Text key={line} level={5} tone="subtle">
          {line}
        </Text>
      ))}
      {content.kind === 'workout' ? (
        <Button label={ITEM_COPY.start} onPress={start} fullWidth />
      ) : null}
      <ContentView content={content} />
      <ItemActions
        found={found}
        group={group === null ? null : { owner: group.role === 'owner' }}
        onRemoved={goBack}
      />
    </View>
  );
}

export function ItemScreen({ id }: { readonly id: string | null }) {
  const book = useBook();
  const goBack = useGoBack(routes.coaches);
  const found = id === null ? null : findItem(id, book.data);
  return (
    <Screen scroll>
      <Header title={found === null ? '' : contentOf(found).title} backFallback={routes.coaches} />
      {found !== null ? (
        <Body found={found} />
      ) : book.data === undefined && book.isError ? (
        <ErrorState error={book.error} onRetry={() => void book.refetch()} />
      ) : book.data === undefined && id !== null ? (
        <LoadingState label={BOOK_COPY.loading} />
      ) : (
        <EmptyState
          title={ITEM_COPY.notFound}
          action={{ label: ITEM_COPY.back, onPress: goBack }}
        />
      )}
    </Screen>
  );
}
