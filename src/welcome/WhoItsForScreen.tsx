// Who it's for (C-02): friends with a group chat, adults only, and the alcohol line (PRD-001 6.14,
// word for word) in its own card; then the group rules in three lines (PRD-001 6.13), which no
// frame draws; then Continue to the email step, once the phone's store has had its say about the
// person's age (US-309, src/age/use-age.ts): under 18 stops at "Fourteen is for 18 and over".

import { useRouter } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import CalendarDays from 'lucide-react-native/icons/calendar';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import Users from 'lucide-react-native/icons/users';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { useContinueToSignUp } from '../age/use-age';
import { routes } from '../navigation/routes';
import { FlowScreen } from '../onboarding/FlowScreen';
import { useTokens } from '../styles/theme';
import { Button, Card, Text } from '../ui';
import { ICON_STROKE } from '../ui/paint';
import { GROUP_RULES, WHO_COPY } from './strings';

const LINE_LEVEL = 1;
const RULE_LEVEL = 2;
const RULES_TITLE_LEVEL = 5;
const ICON_SIZE = 22;

function Item({ icon: Icon, text }: { readonly icon: LucideIcon; readonly text: string }) {
  const { colours, spacing } = useTokens();
  return (
    <View style={[styles.item, { gap: spacing.space3 }]}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Icon size={ICON_SIZE} color={colours.foreground} strokeWidth={ICON_STROKE} />
      </View>
      <Text level={LINE_LEVEL} style={styles.words}>
        {text}
      </Text>
    </View>
  );
}

function Rules() {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text variant="title" level={RULES_TITLE_LEVEL} accessibilityRole="header">
        {WHO_COPY.rulesTitle}
      </Text>
      {GROUP_RULES.map((rule, index) => (
        <Text key={rule} level={RULE_LEVEL}>
          {`${index + 1}. ${rule}`}
        </Text>
      ))}
    </View>
  );
}

export function WhoItsForScreen() {
  const router = useRouter();
  const { spacing } = useTokens();
  const toSignUp = useCallback(() => router.push(routes.signUp), [router]);
  const age = useContinueToSignUp(toSignUp);
  return (
    <FlowScreen
      title={WHO_COPY.title}
      backFallback={routes.welcome}
      footer={<Button label={WHO_COPY.continue} onPress={age.go} busy={age.checking} fullWidth />}
    >
      <View style={{ gap: spacing.space5 }}>
        <Item icon={Users} text={WHO_COPY.friends} />
        <Item icon={CalendarDays} text={WHO_COPY.adults} />
      </View>
      <Card padding="space4">
        <Item icon={CircleAlert} text={WHO_COPY.alcohol} />
      </Card>
      <Rules />
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'flex-start' },
  words: { flex: 1 },
});
