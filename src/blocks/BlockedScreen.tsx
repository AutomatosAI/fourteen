// Blocked people (US-120), pushed on Me's stack from Settings: the people the person blocked who
// are in their group now (GET /v1/blocks), each with Unblock. A refused unblock says why.

import UserX from 'lucide-react-native/icons/user-x';
import { View } from 'react-native';

import { routes } from '../navigation/routes';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import {
  Button,
  Card,
  ErrorState,
  Header,
  ListRow,
  LoadingState,
  Screen,
  Text,
  useAnnounce,
} from '../ui';
import type { Blocked } from './api';
import { useBlocks, useUnblock } from './use-blocks';
import { BLOCK_COPY } from './strings';
import { blockRefusal } from './words';

const LINE_LEVEL = 4;

function Row({ person }: { readonly person: Blocked }) {
  const unblock = useUnblock();
  const problem = unblock.isError ? blockRefusal(unblock.error) : null;
  useAnnounce(problem);
  return (
    <>
      <ListRow
        title={person.displayName}
        icon={UserX}
        trailing={
          <Button
            label={BLOCK_COPY.unblock}
            variant="outline"
            size="sm"
            busy={unblock.isPending}
            accessibilityLabel={BLOCK_COPY.unblockLabel(person.displayName)}
            onPress={() => unblock.mutate(person.memberId)}
          />
        }
      />
      {problem === null ? null : (
        <Text level={LINE_LEVEL} tone="danger" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
    </>
  );
}

function List({ people }: { readonly people: readonly Blocked[] }) {
  if (people.length === 0) {
    return (
      <Text level={LINE_LEVEL} tone="muted">
        {BLOCK_COPY.none}
      </Text>
    );
  }
  return (
    <Card padding="space2">
      {people.map((person) => (
        <Row key={person.memberId} person={person} />
      ))}
    </Card>
  );
}

export function BlockedScreen() {
  const { spacing } = useTokens();
  const query = useBlocks();
  return (
    <Screen scroll edges={TAB_SCREEN_EDGES}>
      <Header title={BLOCK_COPY.title} backFallback={routes.settings} />
      <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
        <Text level={LINE_LEVEL} tone="muted">
          {BLOCK_COPY.intro}
        </Text>
        {query.data !== undefined ? (
          <List people={query.data} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <LoadingState label={BLOCK_COPY.loading} />
        )}
      </View>
    </Screen>
  );
}
