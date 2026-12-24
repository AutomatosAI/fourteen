// Let workouts check in by themselves (C-06; US-105, US-106; app standard 7.3): the app's own words
// before the system's prompt, saying what is read and why, what is written, and that the
// check-in by hand is there instead. "Continue" shows the system's prompt (workouts, and weight when
// the person switched it on); "Not now" is remembered as the ask policy says. A phone whose store
// cannot be read is told so and offered the check-in by hand. Either way the person goes on to
// Today (or back to Settings).

import { useState } from 'react';
import { View } from 'react-native';

import { routes } from '../navigation/routes';
import { useGoBack } from '../navigation/use-go-back';
import { FlowScreen } from '../onboarding/FlowScreen';
import { useTokens } from '../styles/theme';
import { Button, Card, LoadingState, Text, useToast } from '../ui';
import { UI_COPY } from '../ui/strings';
import { weightEntry } from '../weight/use-weight';
import { HEALTH_ASK_COPY, HEALTH_MISSING_COPY, STORE_NAME } from './strings';
import { missingWords } from './words';
import type { HealthAvailability } from './types';
import { askHealth, declineHealth, useHealthAvailability, useHealthPort } from './use-health';

const LINE_LEVEL = 3;

function Point({ title, body }: { readonly title: string; readonly body: string }) {
  return (
    <Text level={LINE_LEVEL}>
      <Text level={LINE_LEVEL} weight={600}>
        {title}
      </Text>
      {` ${body}`}
    </Text>
  );
}

function Missing({ found, store }: { readonly found: HealthAvailability; readonly store: string }) {
  const { spacing } = useTokens();
  const words = missingWords(found, store);
  if (words === null) return null;
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {words.title}
        </Text>
        <Text level={LINE_LEVEL} tone="muted">
          {words.body}
        </Text>
      </View>
    </Card>
  );
}

function Footer(props: {
  readonly ready: boolean;
  readonly busy: boolean;
  readonly onContinue: () => void;
  readonly onNotNow: () => void;
  readonly onByHand: () => void;
}) {
  const { spacing } = useTokens();
  if (!props.ready) {
    return <Button label={HEALTH_MISSING_COPY.byHand} onPress={props.onByHand} fullWidth />;
  }
  return (
    <View style={{ gap: spacing.space2 }}>
      <Button
        label={HEALTH_ASK_COPY.continue}
        onPress={props.onContinue}
        busy={props.busy}
        fullWidth
      />
      <Button label={HEALTH_ASK_COPY.notNow} onPress={props.onNotNow} variant="ghost" fullWidth />
      <Text level={5} tone="muted">
        {HEALTH_ASK_COPY.foot}
      </Text>
    </View>
  );
}

export function HealthAskScreen() {
  const { spacing } = useTokens();
  const toast = useToast();
  const port = useHealthPort();
  const store = STORE_NAME[port.source];
  const writes = HEALTH_ASK_COPY.write[port.source];
  const found = useHealthAvailability();
  const leave = useGoBack(routes.home);
  const [busy, setBusy] = useState(false);
  const onContinue = async () => {
    setBusy(true);
    const answer = await askHealth(weightEntry.get().mode === 'only_me');
    setBusy(false);
    if (answer === 'failed') toast.show(HEALTH_ASK_COPY.promptFailed(store));
    if (answer === 'refused') toast.show(HEALTH_ASK_COPY.refused(store));
    leave();
  };
  const onNotNow = () => {
    declineHealth(Date.now());
    leave();
  };
  return (
    <FlowScreen
      title={HEALTH_ASK_COPY.title}
      lead={found === 'available' ? HEALTH_ASK_COPY.lead(store) : undefined}
      backFallback={routes.home}
      footer={
        <Footer
          ready={found === 'available'}
          busy={busy}
          onContinue={() => void onContinue()}
          onNotNow={onNotNow}
          onByHand={leave}
        />
      }
    >
      {found === null ? <LoadingState label={UI_COPY.loading} inline /> : null}
      {found === null ? null : <Missing found={found} store={store} />}
      {found === 'available' ? (
        <View style={{ gap: spacing.space3 }}>
          <Point title={HEALTH_ASK_COPY.readTitle} body={HEALTH_ASK_COPY.readBody} />
          <Point title={HEALTH_ASK_COPY.weightTitle} body={HEALTH_ASK_COPY.weightBody} />
          <Point title={writes.title} body={writes.body} />
        </View>
      ) : null}
    </FlowScreen>
  );
}
