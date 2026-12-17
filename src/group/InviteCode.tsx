// The invite's six characters, drawn as the frame draws them (C-05 step 3, C-GS): one box each, in
// the mono face. Read out as one thing ("Invite code K7Q2MX"), never character by character.

import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import { INVITE_COPY } from './strings';

const CHARACTER_LEVEL = 4;
const BOX_SIZE = 44;

export function InviteCode({
  code,
  label = INVITE_COPY.codeLabel(code),
}: {
  readonly code: string;
  /** What it is, read out, when it is not a group's invite (the league's code). */
  readonly label?: string;
}) {
  const { colours, spacing, radii } = useTokens();
  const box = {
    borderColor: colours.border,
    backgroundColor: colours.card,
    borderRadius: radii.control,
  };
  return (
    <View
      style={[styles.row, { gap: spacing.space2 }]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
    >
      {[...code].map((character, index) => (
        <View key={`${index}-${character}`} style={[styles.box, box]}>
          <Text variant="mono" level={CHARACTER_LEVEL}>
            {character}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center' },
  box: {
    width: BOX_SIZE,
    height: BOX_SIZE,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
