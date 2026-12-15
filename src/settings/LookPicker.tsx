// Settings' looks (Appearance): four tappable previews in two rows of two, each a small drawing
// painted from that look's own colours in the scheme on screen (look-picker.ts: the page, a card,
// dry days, sessions and the crown) with its name under it. One radio group to VoiceOver and
// TalkBack: each look is a radio, named by its words, checked when picked. The picked one shows a
// ring and a tick, never colour alone. A tap repaints the app at once and is kept on this phone
// (src/styles/look-choice.ts). Each choice is at least 44 pt tall, and its name wraps at the
// largest text sizes.

import Check from 'lucide-react-native/icons/check';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CrownMark } from '../boards/CrownMark';
import { useTheme, useTokens } from '../styles/theme';
import { Text } from '../ui';
import { ICON_STROKE, MIN_TOUCH } from '../ui/paint';
import { lookOptions, type LookOption, type LookPreviewPaint } from './look-picker';
import { SETTINGS_COPY } from './strings';

const PER_ROW = 2;
const RING = 2;
const PREVIEW_HEIGHT = 76;
const DOT = 8;
const SQUARE_RADIUS = 2;
const MARKS = 3;
const TICK = 22;
const TICK_ICON = 14;
const PRESSED_OPACITY = 0.85;
const NAME_LEVEL = 4;

/** The small drawing: the look's page, a card on it, dry days, sessions and the crown. */
function Preview({ paint }: { readonly paint: LookPreviewPaint }) {
  const { radii, spacing } = useTokens();
  const marks = Array.from({ length: MARKS }, (_, index) => index);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.preview,
        { backgroundColor: paint.page, borderRadius: radii.segment, padding: spacing.space2 },
      ]}
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: paint.card,
            borderColor: paint.line,
            borderRadius: radii.chip,
            padding: spacing.space2,
            gap: spacing.space1,
          },
        ]}
      >
        <View style={[styles.row, { gap: spacing.space1 }]}>
          {marks.map((index) => (
            <View key={index} style={[styles.dot, { backgroundColor: paint.dry }]} />
          ))}
          <View style={styles.grow} />
          <CrownMark colour={paint.crown} />
        </View>
        <View style={[styles.row, { gap: spacing.space1 }]}>
          {marks.map((index) => (
            <View key={index} style={[styles.square, { backgroundColor: paint.session }]} />
          ))}
        </View>
      </View>
    </View>
  );
}

type ChoiceProps = {
  readonly option: LookOption;
  readonly selected: boolean;
  readonly onPick: () => void;
};

function Choice({ option, selected, onPick }: ChoiceProps) {
  const { colours, radii, spacing } = useTokens();
  return (
    <Pressable
      onPress={onPick}
      accessibilityRole="radio"
      accessibilityLabel={option.name}
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [
        styles.choice,
        {
          minHeight: MIN_TOUCH,
          borderRadius: radii.panel,
          borderColor: selected ? colours.primary : colours.border,
          padding: spacing.space2,
          gap: spacing.space2,
          opacity: pressed ? PRESSED_OPACITY : 1,
        },
      ]}
    >
      <Preview paint={option.paint} />
      <Text level={NAME_LEVEL} weight={selected ? 700 : 500}>
        {option.name}
      </Text>
      {selected ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.tick,
            { backgroundColor: colours.primary, top: spacing.space1, right: spacing.space1 },
          ]}
        >
          <Check size={TICK_ICON} color={colours.primaryForeground} strokeWidth={ICON_STROKE} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** The four looks, two to a row. */
export function LookPicker() {
  const { look, setLook, scheme } = useTheme();
  const { spacing } = useTokens();
  const options = useMemo(() => lookOptions(scheme), [scheme]);
  const rows = Array.from({ length: Math.ceil(options.length / PER_ROW) }, (_, index) =>
    options.slice(index * PER_ROW, index * PER_ROW + PER_ROW),
  );
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={SETTINGS_COPY.lookLabel}
      style={{ gap: spacing.space3 }}
    >
      {rows.map((row) => (
        <View
          key={row.map((each) => each.look).join()}
          style={[styles.pair, { gap: spacing.space3 }]}
        >
          {row.map((option) => (
            <Choice
              key={option.look}
              option={option}
              selected={option.look === look}
              onPick={() => setLook(option.look)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  pair: { flexDirection: 'row', alignItems: 'stretch' },
  grow: { flex: 1 },
  choice: { flex: 1, borderWidth: RING },
  preview: { height: PREVIEW_HEIGHT, justifyContent: 'center' },
  card: { borderWidth: StyleSheet.hairlineWidth },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  square: { width: DOT, height: DOT, borderRadius: SQUARE_RADIUS },
  tick: {
    position: 'absolute',
    width: TICK,
    height: TICK,
    borderRadius: TICK / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
