// The invite card as drawn (C-19): "Fourteen", "Private group · by invite", the group's name, the
// inviter's line, their initial and name, and the code. It is a picture to be shared, so it is
// read out as one thing; `collapsable={false}` keeps the view whole on Android for the capture.

import { forwardRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import type { InviteCardWords } from './invite-card';
import { InviteCode } from './InviteCode';

const DISC_SIZE = 40;

export const InvitePicture = forwardRef<View, { readonly words: InviteCardWords }>(
  function InvitePicture({ words }, ref) {
    const { colours, spacing, radii } = useTokens();
    const card = {
      backgroundColor: colours.card,
      borderColor: colours.border,
      borderRadius: radii.card,
      padding: spacing.space5,
      gap: spacing.space4,
    };
    return (
      <View
        ref={ref}
        collapsable={false}
        style={[styles.card, card]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={words.label}
      >
        <View style={{ gap: spacing.space1 }}>
          <Text variant="eyebrow">{words.mark}</Text>
          <Text level={5} tone="muted">
            {words.tag}
          </Text>
        </View>
        <Text variant="title" level={2}>
          {words.group}
        </Text>
        <Text level={3}>{words.line}</Text>
        <View style={[styles.row, { gap: spacing.space2 }]}>
          <View
            style={[styles.disc, { backgroundColor: colours.secondary, borderRadius: radii.full }]}
          >
            <Text level={3} weight={600}>
              {words.initial}
            </Text>
          </View>
          <Text level={4} weight={600}>
            {words.name}
          </Text>
        </View>
        <InviteCode code={words.code} />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center' },
  disc: { width: DISC_SIZE, height: DISC_SIZE, alignItems: 'center', justifyContent: 'center' },
});
