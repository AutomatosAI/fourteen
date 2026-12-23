// The week's dinners by day (PRD-004 US-404): each night its day (and "Tonight"), the dish, how long
// and how many it serves, and whose leftovers it uses; a tap opens the recipe (DinnerScreen.tsx).
// The same rows for the dinners kept and for Chef's draft. A row is one button, well over 44 tall.

import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Card, Divider, Text } from '../ui';
import { ICON_STROKE } from '../ui/paint';
import type { Dinner, Dinners, Night } from './content';
import { dinnerPath } from './paths';
import { DINNERS_COPY } from './strings';
import { nightName } from './week';

const CHEVRON_SIZE = 18;
const ROW_LEAST = 64;

function NightRow({ week, dinner, tonight, onPress }: NightRowProps) {
  const { colours, spacing } = useTokens();
  const { recipe, leftoversFrom } = dinner;
  const day = nightName(week, dinner.day);
  const when = tonight ? `${day} · ${DINNERS_COPY.tonight}` : day;
  const length = DINNERS_COPY.nightLine(recipe.minutes, recipe.serves);
  const uses =
    leftoversFrom === null ? null : DINNERS_COPY.leftovers(nightName(week, leftoversFrom));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[when, recipe.title, length, uses]
        .filter((each) => each !== null)
        .join(', ')}
      style={[styles.row, { gap: spacing.space3, paddingVertical: spacing.space3 }]}
    >
      <View style={[styles.words, { gap: spacing.space1 }]}>
        <Text variant="eyebrow" tone={tonight ? 'default' : 'muted'}>
          {when}
        </Text>
        <Text variant="title" level={5}>
          {recipe.title}
        </Text>
        <Text level={5} tone="muted">
          {length}
        </Text>
        {uses === null ? null : (
          <Text level={5} tone="muted">
            {uses}
          </Text>
        )}
      </View>
      <ChevronRight size={CHEVRON_SIZE} color={colours.mutedForeground} strokeWidth={ICON_STROKE} />
    </Pressable>
  );
}

type NightRowProps = Readonly<{
  week: string;
  dinner: Dinner;
  tonight: boolean;
  onPress: () => void;
}>;

export type NightRowsProps = Readonly<{
  week: string;
  dinners: Dinners;
  of?: 'kept' | 'draft';
  /** Where a tap goes instead: a group's dinner (src/group-dinners). */
  onOpen?: (night: Night) => void;
  /** Today's night, when it is in this week. */
  tonight: Night | null;
}>;

export function NightRows({ week, dinners, of = 'kept', onOpen, tonight }: NightRowsProps) {
  const router = useRouter();
  const open = onOpen ?? ((night: Night) => router.push(dinnerPath(week, night, of)));
  return (
    <Card padding="space4">
      {dinners.nights.map((dinner, index) => (
        <View key={dinner.day}>
          {index === 0 ? null : <Divider />}
          <NightRow
            week={week}
            dinner={dinner}
            tonight={dinner.day === tonight}
            onPress={() => open(dinner.day)}
          />
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: ROW_LEAST },
  words: { flex: 1, minWidth: 0 },
});
