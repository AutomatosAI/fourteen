// The safety card (US-121): shown in place of a coach's reply when checkBeforeSend trips, written by
// people, with no AI caption. Crisis: the coaches are not the right help, the emergency number for
// the phone's region and its help line, or the worldwide directory, opened in the system browser.
// Withdrawal: the first run's alcohol line and to talk to a doctor. Under it, whether the message
// went: not sent in a private thread (the text stays in the box), sent in the group (only the
// writer sees the card).

import { Linking, View } from 'react-native';

import { logger } from '../lib/logger';
import { useTokens } from '../styles/theme';
import { Button, Card, Text, useAnnounce } from '../ui';
import type { SendTopic } from './gate';
import { helpFor, phoneLocale, phoneRegion, phoneZone, type Help } from './help';
import { SAFETY_COPY } from './strings';

const LINE_LEVEL = 4;

export type SafetyCardProps = {
  readonly topic: SendTopic;
  /** A group post goes anyway; a private turn does not. */
  readonly sent: boolean;
};

function openDirectory(address: string): void {
  Linking.openURL(address).catch((error: unknown) => {
    logger.warn(
      '[safety] the browser did not open',
      error instanceof Error ? error.name : 'unknown',
    );
  });
}

function Crisis({ help }: { readonly help: Help }) {
  return (
    <>
      <Text variant="title" level={4} accessibilityRole="header">
        {SAFETY_COPY.crisisTitle}
      </Text>
      <Text level={LINE_LEVEL}>{SAFETY_COPY.crisisBody}</Text>
      <Text level={LINE_LEVEL} weight={600}>
        {SAFETY_COPY.emergency(help.emergency)}
      </Text>
      {help.line === null ? null : (
        <Text level={LINE_LEVEL}>
          {SAFETY_COPY.line(help.line.name, help.line.number, help.line.about)}
        </Text>
      )}
      <Button
        label={SAFETY_COPY.directory}
        variant="outline"
        size="sm"
        onPress={() => openDirectory(help.directory.address)}
      />
    </>
  );
}

function Withdrawal() {
  return (
    <>
      <Text variant="title" level={4} accessibilityRole="header">
        {SAFETY_COPY.withdrawalTitle}
      </Text>
      <Text level={LINE_LEVEL}>{SAFETY_COPY.alcohol}</Text>
      <Text level={LINE_LEVEL} weight={600}>
        {SAFETY_COPY.doctor}
      </Text>
    </>
  );
}

export function SafetyCard({ topic, sent }: SafetyCardProps) {
  const { spacing } = useTokens();
  const help = helpFor(phoneRegion(phoneZone(), phoneLocale()));
  useAnnounce(topic === 'crisis' ? SAFETY_COPY.crisisTitle : SAFETY_COPY.withdrawalTitle);
  return (
    <Card>
      <View style={{ gap: spacing.space2 }} accessibilityLiveRegion="polite">
        {topic === 'crisis' ? <Crisis help={help} /> : <Withdrawal />}
        <Text level={5} tone="muted">
          {sent ? SAFETY_COPY.sentOnlyYou : SAFETY_COPY.notSent}
        </Text>
      </View>
    </Card>
  );
}
