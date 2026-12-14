// That link goes nowhere (C-Edge-Link-leads-nowhere): an invite link whose code cannot be one. The
// frame's words, then I have a code (Join, through the gates) and Go to Today. The person may be
// signed out: both ways go through the gates.

import { useRouter } from 'expo-router';
import Ticket from 'lucide-react-native/icons/ticket';
import { StyleSheet, View } from 'react-native';

import { routes } from '../navigation/routes';
import { useTokens } from '../styles/theme';
import { Button, EmptyState, Screen } from '../ui';
import { NOWHERE_COPY } from './strings';

export function LinkNowhereScreen() {
  const router = useRouter();
  const { spacing } = useTokens();
  return (
    <Screen>
      <View style={[styles.centre, { gap: spacing.space4, padding: spacing.space4 }]}>
        <EmptyState icon={Ticket} title={NOWHERE_COPY.linkTitle} message={NOWHERE_COPY.body} />
        <Button
          label={NOWHERE_COPY.haveCode}
          onPress={() => router.replace(routes.join)}
          fullWidth
        />
        <Button
          label={NOWHERE_COPY.today}
          onPress={() => router.replace(routes.home)}
          variant="ghost"
          fullWidth
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centre: { flexGrow: 1, justifyContent: 'center' },
});
