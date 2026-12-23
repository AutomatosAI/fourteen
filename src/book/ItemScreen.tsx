// One workout or recipe (PRD-002 US-204, US-205; /coaches/book/{id}), on Coaches's stack: its
// title, who wrote it (a coach's carries the AI caption), the content (ContentView.tsx), then its
// one main action, Start, for a workout (asking first when another is under way, StartWorkout.tsx),
// and what else it offers (ItemActions.tsx). An id of the library (PRD-007, library/id.ts) is read
// from there, any other from the book. While it is read, loading; when that fails, the error with Try
// again; when it is not there, that it is no longer in the library or the book. It is drawn as the
// page of its place (BookPlace.tsx), beside its list on a wide window, where it needs no header.

import { View } from 'react-native';

import { usePaneClose, usePaneHeader } from '../layout/pane';
import { routes } from '../navigation/routes';
import { useGoBack } from '../navigation/use-go-back';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { EmptyState, ErrorState, Header, LoadingState, Text } from '../ui';
import { StartWorkout } from '../workouts/StartWorkout';
import { ContentView } from './ContentView';
import {
  checkInTypeOf,
  contentOf,
  findItem,
  itemLines,
  readOfLibrary,
  type Found,
  type ItemRead,
} from './item';
import { ItemActions } from './ItemActions';
import { isLibraryId } from './library/id';
import { BOOK_LIBRARY_COPY } from './library/strings';
import { useBookLibrary, useLibraryItem } from './library/use-book-library';
import { RecipeHero } from './pictures/RecipeHero';
import { recipePictureOf } from './pictures/stand';
import { BOOK_COPY, ITEM_COPY } from './strings';
import { useBook } from './use-book';

function Body({ found }: { readonly found: Found }) {
  const { spacing } = useTokens();
  const group = useMe().data?.group ?? null;
  const content = contentOf(found);
  // The library's list says which check-in a copy kept from it is: read for a workout in the book.
  const library = useBookLibrary(found.kind !== 'library' && content.kind === 'workout').data;
  const goBack = usePaneClose(
    useGoBack(content.kind === 'workout' ? routes.workouts : routes.recipes),
  );
  const lines = itemLines(found);
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      {content.kind === 'recipe' && found.item.picture !== undefined ? (
        <RecipeHero picture={recipePictureOf(found.item.picture)} />
      ) : null}
      <Text variant="title" level={2} accessibilityRole="header">
        {content.title}
      </Text>
      {lines.map((line) => (
        <Text key={line} level={5} tone="subtle">
          {line}
        </Text>
      ))}
      {content.kind === 'workout' ? (
        <StartWorkout
          label={ITEM_COPY.start}
          input={() => ({
            itemId: found.item.id,
            type: checkInTypeOf(found, library),
            workout: content,
          })}
        />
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

type FrameProps = ItemRead &
  Readonly<{
    onRetry: () => void;
    words: Readonly<{ loading: string; gone: string; back: string }>;
  }>;

function Frame({ found, error, loading, onRetry, words }: FrameProps) {
  const goBack = usePaneClose(useGoBack(routes.coaches));
  const header = usePaneHeader(routes.coaches);
  return (
    <>
      {header === null ? null : (
        <Header title={found === null ? '' : contentOf(found).title} {...header} />
      )}
      {found !== null ? (
        <Body found={found} />
      ) : error !== null ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : loading ? (
        <LoadingState label={words.loading} />
      ) : (
        <EmptyState title={words.gone} action={{ label: words.back, onPress: goBack }} />
      )}
    </>
  );
}

const IN_BOOK: FrameProps['words'] = Object.freeze({
  loading: BOOK_COPY.loading,
  gone: ITEM_COPY.notFound,
  back: ITEM_COPY.back,
});
const IN_LIBRARY: FrameProps['words'] = Object.freeze({
  loading: BOOK_LIBRARY_COPY.itemLoading,
  gone: BOOK_LIBRARY_COPY.gone,
  back: BOOK_LIBRARY_COPY.back,
});

function FromBook({ id }: { readonly id: string | null }) {
  const book = useBook();
  const unread = id !== null && book.data === undefined;
  return (
    <Frame
      found={id === null ? null : findItem(id, book.data)}
      error={unread ? book.error : null}
      loading={unread}
      onRetry={() => void book.refetch()}
      words={IN_BOOK}
    />
  );
}

function FromLibrary({ id }: { readonly id: string }) {
  const { data, error, refetch } = useLibraryItem(id);
  return (
    <Frame {...readOfLibrary(data, error)} onRetry={() => void refetch()} words={IN_LIBRARY} />
  );
}

export function ItemScreen({ id }: { readonly id: string | null }) {
  return id !== null && isLibraryId(id) ? <FromLibrary id={id} /> : <FromBook id={id} />;
}
