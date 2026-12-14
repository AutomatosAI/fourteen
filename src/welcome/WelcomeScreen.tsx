// Welcome (C-01): the name, what Fourteen is, Get started, the line about the Terms and the privacy
// policy (each opened in the phone's browser, from the one table of outside links) and, at the
// foot, "Powered by Automatos AI" (product rule 10). The legal line's parts are legal-line.ts.

import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { PoweredBy } from '../brand/PoweredBy';
import { OUTSIDE_PAGES } from '../navigation/links-out';
import { openPage } from '../navigation/open-page';
import { routes } from '../navigation/routes';
import { useTokens } from '../styles/theme';
import { Button, Screen, Text } from '../ui';
import { legalLine } from './legal-line';
import { WELCOME_COPY } from './strings';

const NAME_LEVEL = 1;
const TAGLINE_LEVEL = 1;
const LEGAL_LEVEL = 4;

function LegalLine() {
  const parts = legalLine(OUTSIDE_PAGES);
  if (parts.length === 0) return null;
  return (
    <Text level={LEGAL_LEVEL} tone="muted" style={styles.centred}>
      {parts.map((part) =>
        part.kind === 'words' ? (
          part.text
        ) : (
          <Text
            key={part.page}
            level={LEGAL_LEVEL}
            accessibilityRole="link"
            onPress={() => openPage(part.page)}
            style={styles.link}
          >
            {part.text}
          </Text>
        ),
      )}
    </Text>
  );
}

export function WelcomeScreen() {
  const router = useRouter();
  const { spacing } = useTokens();
  return (
    <Screen scroll padding="space6">
      <View style={[styles.top, { gap: spacing.space4 }]}>
        <Text variant="title" level={NAME_LEVEL} accessibilityRole="header">
          {WELCOME_COPY.name}
        </Text>
        <Text level={TAGLINE_LEVEL} tone="muted">
          {WELCOME_COPY.tagline}
        </Text>
      </View>
      <View style={{ gap: spacing.space5 }}>
        <Button
          label={WELCOME_COPY.getStarted}
          onPress={() => router.push(routes.whoItsFor)}
          fullWidth
        />
        <LegalLine />
        <PoweredBy centred />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexGrow: 1, justifyContent: 'center' },
  centred: { textAlign: 'center' },
  link: { textDecorationLine: 'underline' },
});
