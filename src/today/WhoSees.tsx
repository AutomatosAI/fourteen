// Who sees a number (US-117's labels, drawn on every card that holds one: C-07, C-08, C-12, C-15):
// "The group sees this" beside the people icon, or "Only you" beside the lock, with what it is about
// when a card holds figures seen by different people ("Dry: Only you"). Two more name what is seen
// beyond the group or only in a total: the league (src/league) and the goal (src/goal). Which one is never written
// by hand: the screens ask src/sharing/use-who-sees.ts. The words are read; the icon is drawing
// only.

import Lock from 'lucide-react-native/icons/lock';
import Users from 'lucide-react-native/icons/users';
import { StyleSheet, View } from 'react-native';

import { ICON_STROKE } from '../ui/paint';
import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import { WHO_SEES_COPY } from './strings';

const ICON_SIZE = 14;
const LABEL_LEVEL = 5;

export type Seen = 'group' | 'you' | 'league' | 'total';

/** One sentence each. */
const WORDS: Readonly<Record<Seen, string>> = WHO_SEES_COPY;

export function WhoSees({ seen, what }: { readonly seen: Seen; readonly what?: string }) {
  const { colours, spacing } = useTokens();
  const Icon = seen === 'you' ? Lock : Users;
  const words = WORDS[seen];
  return (
    <View style={[styles.row, { gap: spacing.space1 }]}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Icon size={ICON_SIZE} color={colours.mutedForeground} strokeWidth={ICON_STROKE} />
      </View>
      <Text level={LABEL_LEVEL} tone="muted" weight={500}>
        {what === undefined ? words : WHO_SEES_COPY.of(what, words)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
