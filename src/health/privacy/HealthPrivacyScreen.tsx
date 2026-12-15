// Your health data: the screen Health Connect's "privacy policy" link opens (its permissions
// rationale, plugins/with-health-privacy.js; the link is fourteen://health-privacy, mapped in
// src/navigation/outside-links.ts). Google asks that screen to explain how the app uses and
// handles health data. Signed in or not, it says the same; Done goes home through the gates, and
// the privacy policy opens in the browser when the build has its address.

import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { OUTSIDE_PAGES } from '../../navigation/links-out';
import { openPage } from '../../navigation/open-page';
import { routes } from '../../navigation/routes';
import { useTokens } from '../../styles/theme';
import { Button, Screen, Text } from '../../ui';
import { HEALTH_PRIVACY_COPY } from './strings';

const TITLE_LEVEL = 1;
const HEADING_LEVEL = 4;
const LINE_LEVEL = 5;

export function HealthPrivacyScreen() {
  const router = useRouter();
  const { spacing } = useTokens();
  return (
    <Screen scroll padding="space4">
      <View style={[styles.column, { gap: spacing.space4 }]}>
        <Text level={TITLE_LEVEL} accessibilityRole="header">
          {HEALTH_PRIVACY_COPY.title}
        </Text>
        <Text level={LINE_LEVEL} tone="muted">
          {HEALTH_PRIVACY_COPY.lead}
        </Text>
        {HEALTH_PRIVACY_COPY.sections.map((section) => (
          <View key={section.heading} style={{ gap: spacing.space2 }}>
            <Text level={HEADING_LEVEL} accessibilityRole="header">
              {section.heading}
            </Text>
            {section.lines.map((line) => (
              <Text key={line} level={LINE_LEVEL}>
                {line}
              </Text>
            ))}
          </View>
        ))}
        {OUTSIDE_PAGES.privacy === null ? null : (
          <Button
            label={HEALTH_PRIVACY_COPY.policy}
            onPress={() => openPage('privacy')}
            variant="ghost"
            fullWidth
          />
        )}
        <Button
          label={HEALTH_PRIVACY_COPY.done}
          onPress={() => router.replace(routes.home)}
          fullWidth
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { flexGrow: 1 },
});
