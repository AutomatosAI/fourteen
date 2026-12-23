// The moves library (PRD-006; /coaches/moves), on Coaches's stack from Workouts: every move in
// Fourteen's own copy of wger, a page at a time, by name. The person searches by words in the name
// and narrows by a muscle and a kind of kit (LibraryFilters.tsx); a move opens its page
// (LibraryMoveScreen.tsx). No coach and no AI is in it: the moves are wger's, credited under the list
// and on each move's page. While the first page loads or fails the screen says so, with Try again;
// a next page that fails keeps what is shown and offers Try again under it. It is drawn as the list
// of its place (LibraryRoutes.tsx): beside the move's page on a wide window.

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useListRouter } from '../layout/list-router';
import { routes } from '../navigation/routes';
import { useTokens } from '../styles/theme';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Header,
  ListRow,
  LoadingState,
  Text,
  TextField,
} from '../ui';
import type { SearchAsk } from './api';
import { LibraryFilters } from './LibraryFilters';
import { isNarrowed, movesOf, summaryOf } from './list';
import { libraryMovePath } from './paths';
import { LIBRARY_COPY } from './strings';
import { SEARCH_WAIT_MS, useLibrarySearch, useSettled } from './use-library';

/** As long as a search may be: the server takes no longer. */
const SEARCH_MOST = 60;
const NOTE_LEVEL = 5;

function More({ search }: { readonly search: ReturnType<typeof useLibrarySearch> }) {
  if (search.isFetchNextPageError) {
    return (
      <View>
        <Text level={NOTE_LEVEL} tone="muted">
          {LIBRARY_COPY.moreFailed}
        </Text>
        <Button
          label={LIBRARY_COPY.tryAgain}
          variant="outline"
          onPress={() => void search.fetchNextPage()}
          fullWidth
        />
      </View>
    );
  }
  if (!search.hasNextPage) return null;
  if (search.isFetchingNextPage) return <LoadingState label={LIBRARY_COPY.loadingMore} inline />;
  return (
    <Button
      label={LIBRARY_COPY.more}
      variant="outline"
      onPress={() => void search.fetchNextPage()}
      fullWidth
    />
  );
}

type ResultsProps = Readonly<{
  ask: SearchAsk;
  /** Says which move stands first, to stand beside the list before one is picked. */
  onFirst: (id: number | null) => void;
}>;

function Results({ ask, onFirst }: ResultsProps) {
  const router = useListRouter();
  const search = useLibrarySearch(ask);
  const first = search.data === undefined ? null : (movesOf(search.data.pages)[0]?.id ?? null);
  const answered = search.data !== undefined;
  // while another search is on its way the last one's stays beside the list
  useEffect(() => (answered ? onFirst(first) : undefined), [answered, first, onFirst]);
  if (search.data === undefined) {
    if (search.isError)
      return <ErrorState error={search.error} onRetry={() => void search.refetch()} />;
    return <LoadingState label={LIBRARY_COPY.loading} inline />;
  }
  const moves = movesOf(search.data.pages);
  if (moves.length === 0) {
    return isNarrowed(ask) ? (
      <EmptyState title={LIBRARY_COPY.none} message={LIBRARY_COPY.noneHint} />
    ) : (
      <EmptyState title={LIBRARY_COPY.notReady} message={LIBRARY_COPY.notReadyHint} />
    );
  }
  return (
    <>
      <Card padding="space2">
        {moves.map((move) => (
          <ListRow
            key={move.id}
            title={move.name}
            summary={summaryOf(move)}
            onPress={() => router.push(libraryMovePath(move.id))}
            current={router.marks(libraryMovePath(move.id))}
          />
        ))}
      </Card>
      <More search={search} />
    </>
  );
}

export function LibraryList({ onFirst }: Pick<ResultsProps, 'onFirst'>) {
  const { spacing } = useTokens();
  const [typed, setTyped] = useState('');
  const [muscle, setMuscle] = useState<string | null>(null);
  const [kit, setKit] = useState<string | null>(null);
  const search = useSettled(typed, SEARCH_WAIT_MS);
  return (
    <>
      <Header title={LIBRARY_COPY.title} backFallback={routes.workouts} />
      <View style={[styles.body, { gap: spacing.space5, padding: spacing.space4 }]}>
        <Text level={4} tone="muted">
          {LIBRARY_COPY.lead}
        </Text>
        <TextField
          label={LIBRARY_COPY.search}
          helper={LIBRARY_COPY.searchHelper}
          value={typed}
          onChangeText={setTyped}
          maxLength={SEARCH_MOST}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        <LibraryFilters muscle={muscle} kit={kit} onMuscle={setMuscle} onKit={setKit} />
        <Results ask={{ search, muscle, kit }} onFirst={onFirst} />
        <Text level={NOTE_LEVEL} tone="muted">
          {LIBRARY_COPY.credit}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1 },
});
