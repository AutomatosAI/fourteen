// "Fourteen is for 18 and over" (US-309): where a person goes when the phone's store says they are
// under 18, and where every signed-out screen gives way while the phone keeps that mark
// (app/(auth)/_layout.tsx). No way on, no Back, and no age question. At the next open it reads the
// store again (use-age.ts); only a clear 18 or over goes back to the first screen.

import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';

import { routes } from '../navigation/routes';
import { FlowScreen } from '../onboarding/FlowScreen';
import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import { ADULTS_ONLY_COPY } from './strings';
import { useReadAgainAtOpen } from './use-age';

const LINE_LEVEL = 2;

export function AdultsOnlyScreen() {
  const router = useRouter();
  const { spacing } = useTokens();
  const leave = useCallback(() => router.replace(routes.welcome), [router]);
  useReadAgainAtOpen(leave);
  return (
    <FlowScreen title={ADULTS_ONLY_COPY.title} lead={ADULTS_ONLY_COPY.lead} back={false}>
      <View style={{ gap: spacing.space3 }}>
        <Text level={LINE_LEVEL} tone="muted">
          {ADULTS_ONLY_COPY.again}
        </Text>
      </View>
    </FlowScreen>
  );
}
