// Workouts and Recipes (PRD-002 US-204, US-205), on Coaches's stack: one screen for each kind.
// Its one main action asks the coach for one (Trainer or Chef); then, on Workouts, "Browse the moves"
// (the moves library, PRD-006, src/library), "Carry on" while a workout is under way and their
// programmes (PRD-004, src/programmes), and on Recipes "What can I cook from this?" (US-415,
// CookEntry.tsx) and "Plan my dinners" (PRD-004 US-404, src/dinners); then the
// person's own, the group's book (while they are in a group) and the ones that come with the app,
// each opening its page. The book is the server's (GET /v1/book): while it loads or fails the app's
// own still show, and after a failed refresh the lists stay under the out-of-date line.

import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { COACH_NAME } from '../coaches/strings';
import { DinnersEntry } from '../dinners/DinnersEntry';
import { routes } from '../navigation/routes';
import { LIBRARY_COPY } from '../library/strings';
import { useMe } from '../onboarding/use-me';
import { ProgrammesSection } from '../programmes/ProgrammesSection';
import { useTokens } from '../styles/theme';
import {
  Button,
  Card,
  ErrorState,
  Header,
  ListRow,
  LoadingState,
  OutOfDateNote,
  Screen,
  Section,
  Text,
} from '../ui';
import { CarryOnCard } from '../workouts/CarryOnCard';
import type { Content, ContentKind } from './content';
import { CookEntry } from './CookEntry';
import { itemPath } from './item-path';
import type { BookItem } from './schemas';
import { startersOf } from './starters';
import { BOOK_COPY } from './strings';
import { useBook } from './use-book';

function itemSummary(item: BookItem): string {
  const length = BOOK_COPY.minutes(item.content.minutes);
  if (item.addedBy !== null && item.shared) {
    const who = item.addedBy.you
      ? BOOK_COPY.addedByYou
      : BOOK_COPY.addedBy(item.addedBy.displayName);
    return `${length} · ${who}`;
  }
  if (item.by === 'trainer' || item.by === 'chef') {
    return `${length} · ${BOOK_COPY.fromCoach(COACH_NAME[item.by])}`;
  }
  return length;
}

function Rows({
  items,
}: {
  readonly items: readonly Readonly<{ id: string; content: Content; summary: string }>[];
}) {
  const router = useRouter();
  return (
    <Card padding="space2">
      {items.map((item) => (
        <ListRow
          key={item.id}
          title={item.content.title}
          summary={item.summary}
          onPress={() => router.push(itemPath(item.id))}
        />
      ))}
    </Card>
  );
}

const ofKind = (kind: ContentKind) => (item: BookItem) => item.content.kind === kind;
const asRows = (items: readonly BookItem[]) =>
  items.map((item) => ({ id: item.id, content: item.content, summary: itemSummary(item) }));

function Empty({ words }: { readonly words: string }) {
  return (
    <Text level={4} tone="muted">
      {words}
    </Text>
  );
}

function Lists({ kind }: { readonly kind: ContentKind }) {
  const book = useBook();
  const inGroup = useMe().data?.group != null;
  if (book.data === undefined) {
    if (book.isError) return <ErrorState error={book.error} onRetry={() => void book.refetch()} />;
    return <LoadingState label={BOOK_COPY.loading} inline />;
  }
  const mine = book.data.mine.filter(ofKind(kind));
  const group = book.data.group.filter(ofKind(kind));
  return (
    <>
      {book.isRefetchError ? <OutOfDateNote words={BOOK_COPY.outOfDate} /> : null}
      <Section title={BOOK_COPY.yours}>
        {mine.length === 0 ? (
          <Empty words={BOOK_COPY.noneYours(kind)} />
        ) : (
          <Rows items={asRows(mine)} />
        )}
      </Section>
      {inGroup ? (
        <Section title={BOOK_COPY.groupBook}>
          {group.length === 0 ? (
            <Empty words={BOOK_COPY.noneGroup} />
          ) : (
            <Rows items={asRows(group)} />
          )}
        </Section>
      ) : null}
    </>
  );
}

export function BookScreen({ kind }: { readonly kind: ContentKind }) {
  const router = useRouter();
  const { spacing } = useTokens();
  const title = kind === 'workout' ? BOOK_COPY.workouts : BOOK_COPY.recipes;
  const starters = startersOf(kind).map((each) => ({
    id: each.id,
    content: each.content,
    summary: BOOK_COPY.minutes(each.content.minutes),
  }));
  return (
    <Screen scroll>
      <Header title={title} backFallback={routes.coaches} />
      <View style={[styles.body, { gap: spacing.space5, padding: spacing.space4 }]}>
        <Text level={4} tone="muted">
          {kind === 'workout' ? BOOK_COPY.workoutsLine : BOOK_COPY.recipesLine}
        </Text>
        <Button
          label={BOOK_COPY.ask(kind)}
          onPress={() => router.push(kind === 'workout' ? routes.askTrainer : routes.askChef)}
          fullWidth
        />
        {kind === 'workout' ? (
          <Button
            label={LIBRARY_COPY.open}
            accessibilityHint={LIBRARY_COPY.openHint}
            variant="outline"
            onPress={() => router.push(routes.moves)}
            fullWidth
          />
        ) : null}
        {kind === 'recipe' ? <CookEntry /> : null}
        {kind === 'workout' ? <CarryOnCard /> : null}
        {kind === 'recipe' ? <DinnersEntry /> : null}
        {kind === 'workout' ? <ProgrammesSection /> : null}
        <Lists kind={kind} />
        <Section title={BOOK_COPY.withTheApp}>
          <Rows items={starters} />
        </Section>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1 },
});
