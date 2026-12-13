// Lost (PRD-001 §4.7 Edges): an app link with no screen. A large '404' behind (the foreground at a
// tenth of its strength: a mark, hidden from accessibility and not scaled by Dynamic Type), the
// title, a line of explanation and one way out, Back to Today (routes.home, through the gate). The
// template drew it in five styles with Auto lost at its foot; Fourteen has one look and no mascot.

import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Text as NativeText, StyleSheet, View } from 'react-native';

import { routes } from '../../navigation/routes';
import { Button, Screen, Text } from '../../ui';
import { tint } from '../../ui/paint';
import { EDGE_COPY } from '../strings';
import { useStyle } from '../theme';

/** How strongly the '404' shows through: a tenth of the foreground. */
const NUMBER_ALPHA = 0.1;

export type LostProps = {
  /** Back to Today; routes.home when omitted. */
  readonly onBack?: () => void;
};

export function Lost({ onBack }: LostProps) {
  const router = useRouter();
  const { tokens, type } = useStyle();
  const { colours, spacing } = tokens;
  const home = useCallback(() => router.replace(routes.home), [router]);
  const copy = EDGE_COPY.lost;
  return (
    <Screen scroll>
      <View style={[styles.middle, { gap: spacing.space4, paddingHorizontal: spacing.space6 }]}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <NativeText
            allowFontScaling={false}
            style={[type.display('lostNumber'), { color: tint(colours.foreground, NUMBER_ALPHA) }]}
          >
            {copy.number}
          </NativeText>
        </View>
        <Text variant="title" level={2} accessibilityRole="header" style={styles.centred}>
          {copy.title}
        </Text>
        <Text tone="muted" style={styles.centred}>
          {copy.message}
        </Text>
      </View>
      <View style={{ padding: spacing.space4 }}>
        <Button label={copy.back} onPress={onBack ?? home} fullWidth />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  centred: { textAlign: 'center' },
});
