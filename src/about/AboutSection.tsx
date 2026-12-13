// Settings → About: the version the app runs (version.ts), "Powered by Automatos AI" under it
// (src/brand/PoweredBy.tsx, product rule 10), then the row that opens the licence list (rule 8.3).

import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import * as Updates from 'expo-updates';
import { View } from 'react-native';

import { PoweredBy } from '../brand/PoweredBy';
import { routes } from '../navigation/routes';
import { useTokens } from '../styles/theme';
import { Card, Divider, ListRow, Section, Text } from '../ui';
import { ABOUT_COPY, LICENCES_COPY } from './strings';
import { versionLabel } from './version';

const VALUE_LEVEL = 2;

/** The binary's facts: app.json's version, the iOS CFBundleVersion and the update it runs. */
const VERSION = versionLabel({
  appVersion: Constants.expoConfig?.version ?? null,
  buildNumber: Constants.platform?.ios?.buildNumber ?? null,
  updateId: Updates.isEmbeddedLaunch ? null : Updates.updateId,
});

function VersionRow() {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space1, paddingVertical: spacing.space3 }}>
      <View accessible accessibilityLabel={`${ABOUT_COPY.version}: ${VERSION}`}>
        <Text variant="eyebrow">{ABOUT_COPY.version}</Text>
        <Text level={VALUE_LEVEL}>{VERSION}</Text>
      </View>
      <PoweredBy />
    </View>
  );
}

export function AboutSection() {
  const router = useRouter();
  return (
    <Section title={LICENCES_COPY.section}>
      <Card>
        <VersionRow />
        <Divider />
        <ListRow
          title={LICENCES_COPY.row}
          accessibilityHint={LICENCES_COPY.rowHint}
          onPress={() => router.push(routes.licences)}
        />
      </Card>
    </Section>
  );
}
