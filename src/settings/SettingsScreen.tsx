// Settings (PRD-001 §4.7, C-18), pushed on Me's stack: Appearance (System, Light or Dark),
// Notifications (the daily dry question and its time, src/reminders; friends' check-ins and quiet
// hours, src/push), Health (reading workouts, src/health), Recipes (Show calories on recipes, kept on
// the phone, src/recipe-figures), Privacy (What the group sees,
// src/sharing; the counting switch, src/counting; Blocked people while there are any, src/blocks), Account with Sign out (app standard
// 8.4: the one clearing, src/session/leave.ts), About (the version, "Powered by Automatos AI" and
// the licence list), and last the destructive row "Delete all my data" (US-119, src/erase). The
// template's server section, style picker, voice, suggestions, readiness, Privacy & legal and
// Remove this phone went with their features (TEMPLATE.md). Nothing about plans (D8). The route
// only mounts it (rule 4.4).

import { View } from 'react-native';

import { AboutSection } from '../about/AboutSection';
import { SignOutButton } from '../app-state/GateStates';
import { HealthSection } from '../health/HealthSection';
import { FiguresSection } from '../recipe-figures/FiguresSection';
import { routes } from '../navigation/routes';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { WatchClearedLine } from '../watch/WatchWords';
import { DeleteAllRow, PrivacySection } from './DataRows';
import { ReminderSection } from '../reminders/ReminderSection';
import { Header, Screen, Section } from '../ui';
import { VoiceSection } from '../voice/settings/VoiceSection';
import { AppearanceSection } from './AppearanceSection';
import { SETTINGS_COPY } from './strings';

export function SettingsScreen() {
  const { spacing } = useTokens();
  return (
    <Screen scroll edges={TAB_SCREEN_EDGES}>
      <Header title={SETTINGS_COPY.title} backFallback={routes.me} />
      <View style={{ gap: spacing.space6, padding: spacing.space4 }}>
        <AppearanceSection />
        <ReminderSection />
        <VoiceSection />
        <HealthSection />
        <FiguresSection />
        <PrivacySection />
        <Section title={SETTINGS_COPY.account}>
          <SignOutButton />
          <WatchClearedLine />
        </Section>
        <AboutSection />
        <DeleteAllRow />
      </View>
    </Screen>
  );
}
