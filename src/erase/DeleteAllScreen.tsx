// Delete all my data (US-119), pushed on Me's stack from Settings' last row: what goes, the one
// thing that stays, then the one confirm (type the word, confirm.ts). Confirming sends DELETE
// /v1/me (erase-store.ts) and the signed-in gate shows "Deleting your data" until the server has
// finished (EraseGate.tsx); nothing on the phone is cleared before that.

import { useState } from 'react';
import { View } from 'react-native';

import { useApiClient } from '../app-state/session';
import { useAuthSession } from '../auth/AuthRoot';
import { routes } from '../navigation/routes';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { Button, Card, Header, Screen, Text, TextField } from '../ui';
import { WatchClearedLine } from '../watch/WatchWords';
import { isConfirmed } from './confirm';
import { appEraseStore } from './erase-store';
import { ERASE_COPY } from './strings';

const LINE_LEVEL = 4;

function Lines({
  heading,
  lines,
}: {
  readonly heading: string;
  readonly lines: readonly string[];
}) {
  const { spacing } = useTokens();
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {heading}
        </Text>
        {lines.map((line) => (
          <Text key={line} level={LINE_LEVEL}>
            {line}
          </Text>
        ))}
      </View>
    </Card>
  );
}

export function DeleteAllScreen() {
  const { spacing } = useTokens();
  const client = useApiClient();
  const { sessionId } = useAuthSession();
  const [typed, setTyped] = useState('');
  const ready = isConfirmed(typed) && sessionId !== null;
  const confirm = () => {
    if (ready) void appEraseStore.send(sessionId, client);
  };
  return (
    <Screen scroll edges={TAB_SCREEN_EDGES}>
      <Header title={ERASE_COPY.title} backFallback={routes.settings} />
      <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
        <Lines heading={ERASE_COPY.goesHeading} lines={ERASE_COPY.goes} />
        <Lines heading={ERASE_COPY.staysHeading} lines={[ERASE_COPY.stays]} />
        <Text level={LINE_LEVEL} tone="muted">
          {ERASE_COPY.phone}
        </Text>
        <WatchClearedLine />
        <TextField
          label={ERASE_COPY.confirmLabel}
          helper={ERASE_COPY.confirmHelper}
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="none"
          autoCorrect={false}
          onSubmitEditing={confirm}
        />
        <Button label={ERASE_COPY.confirm} onPress={confirm} disabled={!ready} fullWidth />
      </View>
    </Screen>
  );
}
