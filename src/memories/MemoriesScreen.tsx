// What Auto knows (C-17; US-118), pushed on Coaches's stack: the line, a row for each memory (its
// words and its date; the server has no "who you told"), Forget on each, "Only you", and "Forget
// all of it" behind one confirm. A "Forget all" that stops half way says some are still there and
// offers the same call again (docs/api.md). Nothing here is kept on the phone.

import Brain from 'lucide-react-native/icons/brain';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { routes } from '../navigation/routes';
import { useTokens } from '../styles/theme';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  Header,
  LoadingState,
  Screen,
  Sheet,
  Text,
  useAnnounce,
  useToast,
} from '../ui';
import type { Memory } from './api';
import { MEMORIES_COPY } from './strings';
import { useForgetAll, useForgetMemory, useMemories } from './use-memories';
import { forgetAllFailure, memoryDate, type ForgetAllFailure } from './words';

const LINE_LEVEL = 4;

function MemoryRow({ memory }: { readonly memory: Memory }) {
  const { spacing } = useTokens();
  const toast = useToast();
  const forget = useForgetMemory();
  const onForget = () =>
    forget.mutate(memory.id, {
      onSuccess: () => toast.show(MEMORIES_COPY.forgotten),
      onError: () => toast.show(MEMORIES_COPY.notForgotten),
    });
  return (
    <View style={[styles.row, { gap: spacing.space3 }]}>
      <View style={[styles.grow, { gap: spacing.space1 }]}>
        <Text level={LINE_LEVEL}>{memory.text}</Text>
        <Text level={5} tone="muted">
          {memoryDate(memory.createdAt)}
        </Text>
      </View>
      <Button
        label={MEMORIES_COPY.forget}
        variant="ghost"
        size="sm"
        onPress={onForget}
        busy={forget.isPending}
      />
    </View>
  );
}

function ConfirmSheet(props: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const { spacing } = useTokens();
  return (
    <Sheet visible={props.visible} onClose={props.onClose}>
      <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {MEMORIES_COPY.confirmTitle}
        </Text>
        <Text level={LINE_LEVEL}>{MEMORIES_COPY.confirmBody}</Text>
        <Button label={MEMORIES_COPY.confirm} variant="primary" onPress={props.onConfirm} />
        <Button label={MEMORIES_COPY.cancel} variant="ghost" onPress={props.onClose} />
      </View>
    </Sheet>
  );
}

function ForgetAll() {
  const { spacing } = useTokens();
  const toast = useToast();
  const forgetAll = useForgetAll();
  const [asking, setAsking] = useState(false);
  const [failure, setFailure] = useState<ForgetAllFailure | null>(null);
  useAnnounce(failure?.words, failure !== null);
  const run = () => {
    setAsking(false);
    setFailure(null);
    forgetAll.mutate(undefined, {
      onSuccess: () => toast.show(MEMORIES_COPY.allForgotten),
      onError: (error) => setFailure(forgetAllFailure(error)),
    });
  };
  return (
    <View style={{ gap: spacing.space2 }}>
      {failure === null ? null : (
        <Text level={LINE_LEVEL} tone="danger" accessibilityLiveRegion="polite">
          {failure.words}
        </Text>
      )}
      <Button
        label={failure?.tryAgain === true ? MEMORIES_COPY.tryAgain : MEMORIES_COPY.forgetAll}
        variant="outline"
        onPress={() => (failure?.tryAgain === true ? run() : setAsking(true))}
        busy={forgetAll.isPending}
      />
      <ConfirmSheet visible={asking} onClose={() => setAsking(false)} onConfirm={run} />
    </View>
  );
}

function Body({ memories }: { readonly memories: readonly Memory[] }) {
  const { spacing } = useTokens();
  if (memories.length === 0) {
    return (
      <EmptyState icon={Brain} title={MEMORIES_COPY.empty} message={MEMORIES_COPY.emptyNote} />
    );
  }
  return (
    <View style={{ gap: spacing.space4 }}>
      <Card>
        <View style={{ gap: spacing.space3 }}>
          {memories.map((memory) => (
            <MemoryRow key={memory.id} memory={memory} />
          ))}
          <Chip label={MEMORIES_COPY.onlyYou} tone="accent" />
        </View>
      </Card>
      <ForgetAll />
    </View>
  );
}

export function MemoriesScreen() {
  const { spacing } = useTokens();
  const query = useMemories();
  return (
    <Screen scroll>
      <Header title={MEMORIES_COPY.title} backFallback={routes.coaches} />
      <View style={{ gap: spacing.space4, paddingHorizontal: spacing.space4 }}>
        <Text level={LINE_LEVEL} tone="muted">
          {MEMORIES_COPY.lead}
        </Text>
        {query.data !== undefined ? (
          <Body memories={query.data} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <LoadingState label={MEMORIES_COPY.loading} />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  grow: { flex: 1 },
});
