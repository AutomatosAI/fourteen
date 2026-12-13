// Settings (PRD-001 §4.7, C-18), pushed on Me's stack: Notifications (the daily dry question and
// its time, src/reminders), Health (reading workouts, src/health), Account with Sign out (app
// standard 8.4: the one clearing, src/session/leave.ts), then About (the version, "Powered by
// Automatos AI" and the licence list). Friends' check-ins and quiet hours come with push (a later
// slice). The template's server section, style and look, voice, suggestions, readiness, Privacy &
// legal and Remove this phone went with their features (TEMPLATE.md). Nothing
// deletes an account (D63); nothing about plans (D8). The route only mounts it (rule 4.4).

import { View } from 'react-native';

import { AboutSection } from '../about/AboutSection';
import { SignOutButton } from '../app-state/GateStates';
import { HealthSection } from '../health/HealthSection';
import { routes } from '../navigation/routes';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { ReminderSection } from '../reminders/ReminderSection';
import { Header, Screen, Section } from '../ui';
import { SETTINGS_COPY } from './strings';

export function SettingsScreen() {
  const { spacing } = useTokens();
  return (
    <Screen scroll edges={TAB_SCREEN_EDGES}>
      <Header title={SETTINGS_COPY.title} backFallback={routes.me} />
      <View style={{ gap: spacing.space6, padding: spacing.space4 }}>
        <ReminderSection />
        <HealthSection />
        <Section title={SETTINGS_COPY.account}>
          <SignOutButton />
        </Section>
        <AboutSection />
      </View>
    </Screen>
  );
}
