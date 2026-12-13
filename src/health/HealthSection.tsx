// Settings' Health section (US-105, US-106; the place the ask policy keeps open after two "Not
// now"s): workouts from Apple Health or Health Connect, on or off. Switching on when the system's
// prompt was never shown opens the app's own ask first (C-06). Off stops reading on this phone; what
// the store lets Fourteen read is changed in the store itself (Health Connect opens from here; on an
// iPhone the Health app holds it, and the row says so). A phone without the store is told so.

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { routes } from '../navigation/routes';
import { useTokens } from '../styles/theme';
import { Button, Section, SwitchRow, Text } from '../ui';
import { isReading } from './memory';
import { HEALTH_ROW_COPY, STORE_NAME } from './strings';
import {
  setHealthReading,
  useHealthAvailability,
  useHealthMemory,
  useHealthPort,
} from './use-health';

export function HealthSection() {
  const router = useRouter();
  const { spacing } = useTokens();
  const port = useHealthPort();
  const memory = useHealthMemory();
  const found = useHealthAvailability();
  const store = STORE_NAME[port.source];
  const reading = isReading(memory);
  const missing = found !== null && found !== 'available';
  const onChange = (on: boolean) => {
    if (on && !memory.ask.asked) router.push(routes.healthAsk);
    else setHealthReading(on);
  };
  const detail = missing
    ? HEALTH_ROW_COPY.missing
    : reading
      ? HEALTH_ROW_COPY.on
      : HEALTH_ROW_COPY.off;
  return (
    <Section title={HEALTH_ROW_COPY.section}>
      <View style={{ gap: spacing.space2 }}>
        <SwitchRow
          title={HEALTH_ROW_COPY.title(store)}
          detail={detail}
          value={reading && !missing}
          onChange={onChange}
          disabled={missing}
        />
        {port.source === 'apple' ? (
          <Text level={5} tone="muted">
            {HEALTH_ROW_COPY.appleNote}
          </Text>
        ) : (
          <Button
            label={HEALTH_ROW_COPY.openStore}
            variant="outline"
            size="sm"
            onPress={port.openSettings}
            disabled={missing}
          />
        )}
      </View>
    </Section>
  );
}
