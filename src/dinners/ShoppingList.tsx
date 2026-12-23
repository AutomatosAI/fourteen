// The week's one shopping list (PRD-004 US-404), for use in a shop: a card an aisle, in the order a
// shop is walked, each item a tall row with a big tick; how many are ticked, Share as plain text,
// and Untick everything. A tick is kept on this phone only (ticks.ts). A ticked item is marked, its
// words are struck through and VoiceOver hears it checked: never colour alone. Before the dinners
// are kept the list is only to read (DraftList).

import Check from 'lucide-react-native/icons/check';
import Share2 from 'lucide-react-native/icons/share-2';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Card, Text, useToast } from '../ui';
import { ICON_STROKE } from '../ui/paint';
import type { Dinners } from './content';
import { shareList } from './share-list';
import { keysOf, shoppingList, type ListItem } from './shopping';
import { SHOPPING_COPY } from './strings';
import { useTicks } from './use-planner';

const BOX = 30;
const TICK = 22;
const ROW_LEAST = 56;
const WORDS_LEVEL = 2;
const NOTE_LEVEL = 5;

/** One thing to tick. A group's list draws it too (src/group-dinners), with who ticked it. */
export function TickRow({ item, ticked, onPress, label, note = null, trailing }: TickRowProps) {
  const { colours, radii, spacing } = useTokens();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: ticked }}
      accessibilityLabel={label ?? item.words}
      style={[styles.row, { gap: spacing.space4, paddingVertical: spacing.space2 }]}
    >
      <View
        style={[
          styles.box,
          {
            borderColor: ticked ? colours.foreground : colours.border,
            borderRadius: radii.control,
            backgroundColor: ticked ? colours.secondary : colours.card,
          },
        ]}
      >
        {ticked ? <Check size={TICK} color={colours.foreground} strokeWidth={ICON_STROKE} /> : null}
      </View>
      <View style={styles.words}>
        <Text
          level={WORDS_LEVEL}
          tone={ticked ? 'muted' : 'default'}
          style={ticked ? styles.struck : null}
        >
          {item.words}
        </Text>
        {note === null ? null : <Text level={NOTE_LEVEL}>{note}</Text>}
      </View>
      {trailing}
    </Pressable>
  );
}

export type TickRowProps = Readonly<{
  item: Pick<ListItem, 'words'>;
  ticked: boolean;
  onPress: () => void;
  /** VoiceOver's name when the row says more than the thing. */
  label?: string;
  /** A small line under the thing: a group's tick that has not been sent. */
  note?: string | null;
  trailing?: ReactNode;
}>;

export type ShoppingListProps = Readonly<{ week: string; dinners: Dinners }>;

export function ShoppingList({ week, dinners }: ShoppingListProps) {
  const { spacing } = useTokens();
  const toast = useToast();
  const { ticked, toggle, clear } = useTicks(week);
  const list = shoppingList(dinners);
  const keys = keysOf(list);
  const done = keys.filter((key) => ticked.has(key)).length;
  const share = () =>
    void shareList(list).then((opened) => {
      if (!opened) toast.show(SHOPPING_COPY.shareFailed);
    });
  return (
    <View style={{ gap: spacing.space4 }}>
      <View style={{ gap: spacing.space1 }}>
        <Text variant="title" level={5}>
          {SHOPPING_COPY.count(done, keys.length)}
        </Text>
        <Text level={5} tone="muted">
          {SHOPPING_COPY.hint}
        </Text>
      </View>
      {list.map((each) => (
        <Card
          key={each.aisle}
          padding="space4"
          header={{ label: SHOPPING_COPY.aisles[each.aisle] }}
        >
          {each.items.map((item) => (
            <TickRow
              key={item.key}
              item={item}
              ticked={ticked.has(item.key)}
              onPress={() => toggle(item.key, keys)}
            />
          ))}
        </Card>
      ))}
      <Button
        label={SHOPPING_COPY.share}
        icon={Share2}
        variant="outline"
        onPress={share}
        fullWidth
      />
      {done === 0 ? null : (
        <Button label={SHOPPING_COPY.clear} variant="ghost" onPress={clear} fullWidth />
      )}
    </View>
  );
}

/** The draft's list, to read: nothing is ticked until the dinners are kept. */
export function DraftList({ dinners }: { readonly dinners: Dinners }) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space3 }}>
      {shoppingList(dinners).map((each) => (
        <Card
          key={each.aisle}
          padding="space4"
          header={{ label: SHOPPING_COPY.aisles[each.aisle] }}
        >
          <View style={{ gap: spacing.space2 }}>
            {each.items.map((item) => (
              <Text key={item.key} level={3}>
                {item.words}
              </Text>
            ))}
          </View>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: ROW_LEAST },
  box: {
    width: BOX,
    height: BOX,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1 },
  struck: { textDecorationLine: 'line-through' },
});
