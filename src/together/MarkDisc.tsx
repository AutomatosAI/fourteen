// One person's circle: their initial, filled once they have finished, an outline until then. With no
// signal the others' go grey. Drawing only: the line beside it says who and how far.

import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useRoles, useTokens } from '../styles/theme';
import { avatarRole } from '../ui/avatar-fill';
import { Text } from '../ui';
import type { Mark } from './room-view';

const DISC = 32;
const RING = 2;
const INITIAL_LEVEL = 5;
/** The room an initial takes at the usual text size: the circle grows with it and stays round. */
const INITIAL_ROOM = 24;

export function MarkDisc({ mark, grey }: Readonly<{ mark: Mark; grey: boolean }>) {
  const { colours, radii } = useTokens();
  const roles = useRoles();
  const size = Math.max(DISC, Math.round(INITIAL_ROOM * useWindowDimensions().fontScale));
  const fill = grey ? colours.muted : roles[avatarRole(mark.name, mark.you)];
  const ring = mark.done ? fill : grey ? colours.muted : colours.mutedForeground;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.disc,
        { width: size, height: size, borderRadius: radii.full, borderColor: ring },
        mark.done ? { backgroundColor: fill } : null,
      ]}
    >
      <Text level={INITIAL_LEVEL} weight={700} tone={grey ? 'muted' : undefined}>
        {mark.initial}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  disc: {
    borderWidth: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
