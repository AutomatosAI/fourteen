// "Deleting your data" (US-119): the screen the app shows in place of everything else from the
// moment delete-all is confirmed (or a route answers 409 erase_in_progress) until the server's 204
// or a 401. While the call is on its way, a spinner; after a failure (502, 503, no network) or with
// the delete begun elsewhere, what happened and "Try again", which sends the same DELETE /v1/me.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, LoadingState, Screen, Text, useAnnounce } from '../ui';
import { isSending, type EraseFailure, type EraseState } from './machine';
import { ERASE_COPY } from './strings';

const FAILURE_WORDS: Readonly<Record<EraseFailure, string>> = Object.freeze({
  network: ERASE_COPY.failedNetwork,
  busy: ERASE_COPY.failedBusy,
  server: ERASE_COPY.failedServer,
});

/** What the screen says under its title for a state. */
export function deletingWords(state: EraseState): string {
  switch (state.kind) {
    case 'failed':
      return FAILURE_WORDS[state.failure];
    case 'waiting':
      return ERASE_COPY.waiting;
    case 'clearing':
      return ERASE_COPY.clearing;
    default:
      return ERASE_COPY.deletingBody;
  }
}

export type DeletingScreenProps = Readonly<{ state: EraseState; onTryAgain: () => void }>;

export function DeletingScreen({ state, onTryAgain }: DeletingScreenProps) {
  const { spacing } = useTokens();
  const sending = isSending(state);
  const words = deletingWords(state);
  useAnnounce(words, true, { changesOnly: true });
  return (
    <Screen scroll>
      <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
        <Text variant="title" level={2} accessibilityRole="header">
          {ERASE_COPY.deleting}
        </Text>
        <Text level={4} tone="muted" accessibilityLiveRegion="polite">
          {words}
        </Text>
        {sending ? (
          <LoadingState inline label={ERASE_COPY.deleting} />
        ) : (
          <Button label={ERASE_COPY.tryAgain} onPress={onTryAgain} fullWidth />
        )}
      </View>
    </Screen>
  );
}
