// Settings (PRD-001 §4.7), pushed on Me's stack: Account with Sign out (app standard 8.4: the one
// clearing, src/session/leave.ts), then About (the version, "Powered by Automatos AI" and the
// licence list). The template's server section, style and look, notifications, voice, suggestions,
// readiness, Privacy & legal and Remove this phone went with their features (TEMPLATE.md). Nothing
// deletes an account (D63); nothing about plans (D8). The route only mounts it (rule 4.4).

import { View } from 'react-native';

import { AboutSection } from '../about/AboutSection';
import { SignOutButton } from '../app-state/GateStates';
import { routes } from '../navigation/routes';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { Header, Screen, Section } from '../ui';
import { SETTINGS_COPY } from './strings';

export function SettingsScreen() {
  const { spacing } = useTokens();
  return (
    <Screen scroll edges={TAB_SCREEN_EDGES}>
      <Header title={SETTINGS_COPY.title} backFallback={routes.me} />
      <View style={{ gap: spacing.space6, padding: spacing.space4 }}>
        <Section title={SETTINGS_COPY.account}>
          <SignOutButton />
        </Section>
        <AboutSection />
      </View>
    </Screen>
  );
}
