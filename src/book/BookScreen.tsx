// Workouts and Recipes (PRD-002 US-204, US-205), on Coaches's stack: one screen for each kind.
// Its one main action asks the coach for one (Trainer or Chef); then, on Workouts, "Browse the moves"
// (the moves library, PRD-006, src/library), "Carry on" while a workout is under way and their
// programmes (PRD-004, src/programmes), and on Recipes "What can I cook from this?" (US-415,
// CookEntry.tsx) and "Plan my dinners" (PRD-004 US-404, src/dinners); then the
// person's own, the group's book (while they are in a group) and the library, the ones there for
// everyone (PRD-007, library/BookLibrarySection.tsx), each opening its page. The book and the library
// are the server's, read apart: while one loads or fails the other still shows, and after a failed
// refresh the lists stay under one out-of-date line. It is drawn as the list of its place
// (BookPlace.tsx): beside the item's page on a wide window.

import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { COACH_NAME } from '../coaches/strings';
import { DinnersEntry } from '../dinners/DinnersEntry';
import { routes } from '../navigation/routes';
import { useListRouter } from '../layout/list-router';
import { LIBRARY_COPY } from '../library/strings';
import { useMe } from '../onboarding/use-me';
import { ProgrammesSection } from '../programmes/ProgrammesSection';
import { useTokens } from '../styles/theme';
import {
  Button,
  Card,
  ErrorState,
  Header,
  LoadingState,
  OutOfDateNote,
  Section,
  SectionNote,
  Text,
} from '../ui';
import { CarryOnCard } from '../workouts/CarryOnCard';
import type { ContentKind } from './content';
import { CookEntry } from './CookEntry';
import { itemPath } from './item-path';
import { BookLibrarySection } from './library/BookLibrarySection';
import { useBookLibrary } from './library/use-book-library';
import { PictureRow } from './pictures/PictureRow';
import { firstItemId } from './place';
import { itemStand, listNote } from './pictures/stand';
import type { BookItem } from './schemas';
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
  kind,
  items,
}: {
  readonly kind: ContentKind;
  readonly items: readonly BookItem[];
}) {
  const router = useListRouter();
  const { spacing } = useTokens();
  const rows = items.map((item) => ({ item, stand: itemStand(item) }));
  const note = listNote(
    kind,
    rows.map((row) => row.stand),
  );
  return (
    <View style={{ gap: spacing.space2 }}>
      <Card padding="space2">
        {rows.map(({ item, stand }) => (
          <PictureRow
            key={item.id}
            title={item.content.title}
            summary={itemSummary(item)}
            stand={stand}
            onPress={() => router.push(itemPath(item.id))}
            current={router.marks(itemPath(item.id))}
          />
        ))}
      </Card>
      {note === null ? null : <SectionNote>{note}</SectionNote>}
    </View>
  );
}

const ofKind = (kind: ContentKind) => (item: BookItem) => item.content.kind === kind;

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
      <Section title={BOOK_COPY.yours}>
        {mine.length === 0 ? (
          <Empty words={BOOK_COPY.noneYours(kind)} />
        ) : (
          <Rows kind={kind} items={mine} />
        )}
      </Section>
      {inGroup ? (
        <Section title={BOOK_COPY.groupBook}>
          {group.length === 0 ? (
            <Empty words={BOOK_COPY.noneGroup} />
          ) : (
            <Rows kind={kind} items={group} />
          )}
        </Section>
      ) : null}
    </>
  );
}

/** One line over the lists when the last read of the book or of the library failed. */
function OutOfDate() {
  const book = useBook();
  const library = useBookLibrary();
  if (!book.isRefetchError && !library.isRefetchError) return null;
  return <OutOfDateNote words={BOOK_COPY.outOfDate} />;
}

/** Says which item stands first, to stand beside the list before one is picked. */
function useFirstItem(kind: ContentKind, onFirst: (id: string | null) => void): void {
  const first = firstItemId(kind, useBook().data, useBookLibrary().data);
  useEffect(() => onFirst(first), [first, onFirst]);
}

export type BookListProps = Readonly<{
  kind: ContentKind;
  onFirst: (id: string | null) => void;
}>;

export function BookList({ kind, onFirst }: BookListProps) {
  useFirstItem(kind, onFirst);
  const router = useRouter();
  const { spacing } = useTokens();
  const title = kind === 'workout' ? BOOK_COPY.workouts : BOOK_COPY.recipes;
  return (
    <>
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
        <OutOfDate />
        <Lists kind={kind} />
        <BookLibrarySection kind={kind} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1 },
});
