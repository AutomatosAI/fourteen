// A recipe's or a workout's row (PRD-009): its square, its title and one line, and the chevron of a
// row that opens something (as ui/ListRow.tsx draws one). At the large text sizes on a narrow phone
// the square goes above the words (layout.ts). From a server before pictures there is no square, and
// the row is ListRow as it was.

import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useRoomWidth } from '../../layout/pane-width';
import { POINTER } from '../../layout/pointer';
import { useTokens } from '../../styles/theme';
import { ListRow, Text } from '../../ui';
import { ICON_STROKE, joinLabel, MIN_TOUCH } from '../../ui/paint';
import { cardPaint } from '../../ui/variants';
import { rowStacks } from './layout';
import { RowPicture } from './RowPicture';
import type { Stand } from './stand';

const CHEVRON = 16;

export type PictureRowProps = Readonly<{
  title: string;
  summary: string;
  stand: Stand | null | undefined;
  onPress: () => void;
  /** Its page is the one beside the list. */
  current?: boolean;
}>;

export function PictureRow({ title, summary, stand, onPress, current }: PictureRowProps) {
  const { colours, radii, spacing } = useTokens();
  const { fontScale } = useWindowDimensions();
  // the column's own width where it stands beside another
  const width = useRoomWidth();
  const stacked = rowStacks(width, fontScale);
  if (stand == null) {
    return <ListRow title={title} summary={summary} onPress={onPress} current={current} />;
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={joinLabel(title, summary)}
      accessibilityState={current === true ? { selected: true } : undefined}
      style={({ pressed }) => [
        POINTER,
        styles.row,
        stacked ? styles.above : styles.beside,
        { gap: spacing.space3, paddingVertical: spacing.space3, borderRadius: radii.control },
        pressed || current === true
          ? { backgroundColor: cardPaint(colours, true).backgroundColor }
          : null,
      ]}
    >
      <RowPicture stand={stand} />
      <View style={[styles.words, stacked ? styles.across : styles.rest, { gap: spacing.space3 }]}>
        <View style={styles.text}>
          <Text variant="title" level={6}>
            {title}
          </Text>
          <Text level={6} tone="muted">
            {summary}
          </Text>
        </View>
        <ChevronRight size={CHEVRON} color={colours.mutedForeground} strokeWidth={ICON_STROKE} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: MIN_TOUCH },
  beside: { flexDirection: 'row', alignItems: 'center' },
  above: { alignItems: 'flex-start' },
  words: { flexDirection: 'row', alignItems: 'center' },
  rest: { flex: 1, minWidth: 0 },
  across: { alignSelf: 'stretch' },
  text: { flex: 1, minWidth: 0 },
});
