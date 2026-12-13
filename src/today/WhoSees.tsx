// Who sees a number (US-117's labels, drawn on every card that holds one: C-07, C-08, C-12, C-15):
// "The group sees this" beside the people icon, or "Only you" beside the lock. The words are read;
// the icon is drawing only.

import Lock from 'lucide-react-native/icons/lock';
import Users from 'lucide-react-native/icons/users';
import { StyleSheet, View } from 'react-native';

import { ICON_STROKE } from '../ui/paint';
import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import { WHO_SEES_COPY } from './strings';

const ICON_SIZE = 14;
const LABEL_LEVEL = 5;

export type Seen = 'group' | 'you';

export function WhoSees({ seen }: { readonly seen: Seen }) {
  const { colours, spacing } = useTokens();
  const Icon = seen === 'group' ? Users : Lock;
  return (
    <View style={[styles.row, { gap: spacing.space1 }]}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Icon size={ICON_SIZE} color={colours.mutedForeground} strokeWidth={ICON_STROKE} />
      </View>
      <Text level={LABEL_LEVEL} tone="muted" weight={500}>
        {seen === 'group' ? WHO_SEES_COPY.group : WHO_SEES_COPY.you}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
