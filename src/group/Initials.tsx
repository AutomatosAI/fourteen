// The people in a group as the frames draw them (C-05 Join, C-GS): a disc with each name's initial.
// Drawing only: the names are read out by the line beside them, so the row is hidden from VoiceOver
// and TalkBack.

import { StyleSheet, View } from 'react-native';

import { initialOf } from '../lib/words';
import { useTokens } from '../styles/theme';
import { Text } from '../ui';

const INITIAL_LEVEL = 3;
const DISC_SIZE = 36;

export function Initials({ names }: { readonly names: readonly string[] }) {
  const { colours, spacing, radii } = useTokens();
  const disc = { backgroundColor: colours.secondary, borderRadius: radii.full };
  return (
    <View
      style={[styles.row, { gap: spacing.space2 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {names.map((name, index) => (
        <View key={`${index}-${name}`} style={[styles.disc, disc]}>
          <Text level={INITIAL_LEVEL} weight={600}>
            {initialOf(name)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  disc: { width: DISC_SIZE, height: DISC_SIZE, alignItems: 'center', justifyContent: 'center' },
});
