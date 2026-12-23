// The two-column frame (the iPad standard, T4): when wide, a first column of 320 to 400 pt beside a
// second that takes the rest, each scrolling by itself and each with its words no wider than 680.
//
//   narrow="stack" (the default): for a thing beside its context (Today beside the group). Below
//   wide it is one scroll, the first then the second. The frame does the scrolling: hand it plain
//   content, never a list or a ScrollView of your own. `head` stands above both: it scrolls away
//   with them when stacked, and stays put above the two when wide.
//
//   narrow="first" | "second": for a list beside what it opens. Below wide only the one named is
//   shown. Each child brings its own scrolling (a FlatList stays as it is). The pane not shown
//   keeps its size out of sight: with no size its scrolls would go back to their tops. With no
//   second (null: there is nothing to put beside it) the first has all the room at every width.
//
// One tree at every width, so turning or resizing mounts nothing afresh (columns.ts). A screen
// that uses it takes <Screen width="full">. Give `narrow` one of the two kinds for good: moving
// between "stack" and the others would mount the content again.

import { useState, type ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTokens } from '../styles/theme';
import {
  COLUMN_LINE,
  NOTHING_SEEN,
  firstColumnWidth,
  seenAfter,
  splitPanes,
  type NarrowPane,
  type Pane,
} from './columns';
import { columnStyle } from './measures';
import { PaneWidth } from './pane-width';
import { useRailRoom } from './rail-context';
import { useCarriedScroll } from './use-carried-scroll';
import { widthClass } from './width';

export type TwoColumnsProps = Readonly<{
  first: ReactNode;
  second: ReactNode;
  narrow?: 'stack' | NarrowPane;
  /** What stands above both columns ("stack" only), such as a place's title. */
  head?: ReactNode;
  /** The space between the two when one is under the other ("stack" only). */
  gap?: number;
  /**
   * When the frame does the scrolling ("stack"): the content style of the one scroll, or of each
   * column's when wide.
   */
  contentStyle?: StyleProp<ViewStyle>;
  /** Something in the second was touched, whatever else the touch does ("first" and "second" only). */
  onSecondTouch?: () => void;
}>;

/** The window's class, the two columns' widths and the line between them. */
function useColumns() {
  const { colours } = useTokens();
  const { width } = useWindowDimensions();
  const rail = useRailRoom();
  const size = widthClass(width);
  const firstWidth = firstColumnWidth(width - rail);
  return {
    size,
    wide: size === 'wide',
    firstWidth,
    secondWidth: width - rail - firstWidth - COLUMN_LINE,
    line: { borderLeftWidth: COLUMN_LINE, borderLeftColor: colours.border },
  };
}

function Stacked({ first, second, head, gap, contentStyle }: TwoColumnsProps) {
  const { size, wide, firstWidth, line } = useColumns();
  const scroll = useCarriedScroll(wide);
  const column = columnStyle(size, 'reading');
  // the status bar's tap goes to one scroll alone: the one, or the first column
  const inner = { scrollEnabled: wide, contentContainerStyle: wide ? contentStyle : null };
  return (
    <ScrollView
      {...scroll.one}
      style={styles.fill}
      scrollEnabled={!wide}
      scrollsToTop={!wide}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={wide ? styles.fill : [styles.grow, contentStyle]}
    >
      <View style={wide ? null : column} onLayout={scroll.onHeadLayout}>
        {head}
      </View>
      <View style={wide ? styles.row : { gap }}>
        <ScrollView
          {...scroll.first}
          {...inner}
          scrollsToTop={wide}
          style={wide ? [styles.still, { width: firstWidth }] : styles.still}
          keyboardShouldPersistTaps="handled"
        >
          <View style={column} onLayout={scroll.onFirstLayout}>
            {first}
          </View>
        </ScrollView>
        <ScrollView
          {...scroll.second}
          {...inner}
          scrollsToTop={false}
          style={wide ? [styles.fill, second === null ? null : line] : styles.still}
          keyboardShouldPersistTaps="handled"
        >
          <View style={column}>{second}</View>
        </ScrollView>
      </View>
    </ScrollView>
  );
}

type SplitProps = TwoColumnsProps & { readonly narrow: NarrowPane };

function Split({ first, second, narrow, onSecondTouch }: SplitProps) {
  const { size, wide, firstWidth, secondWidth, line } = useColumns();
  const [seen, setSeen] = useState(NOTHING_SEEN);
  // nothing to stand beside the first: it has all the room, in the same tree
  const beside = wide && second !== null;
  const panes = splitPanes(beside ? 'wide' : size === 'wide' ? 'medium' : size, narrow, seen);
  const next = seenAfter(seen, panes);
  if (next !== seen) setSeen(next);
  const column = [styles.fill, columnStyle(size, 'reading')];
  const pane = (
    state: Pane,
    content: ReactNode,
    style: StyleProp<ViewStyle>,
    room: number,
    onTouch?: () => void,
  ) =>
    state.mounted ? (
      <View
        style={state.hidden ? styles.hidden : style}
        onTouchStart={onTouch}
        pointerEvents={state.hidden ? 'none' : 'auto'}
        accessibilityElementsHidden={state.hidden}
        importantForAccessibility={state.hidden ? 'no-hide-descendants' : 'auto'}
      >
        <PaneWidth.Provider value={beside ? room : null}>
          <View style={column}>{content}</View>
        </PaneWidth.Provider>
      </View>
    ) : null;
  return (
    <View style={[styles.fill, beside ? styles.across : null]}>
      {pane(panes.first, first, beside ? { width: firstWidth } : styles.fill, firstWidth)}
      {pane(panes.second, second, [styles.fill, beside ? line : null], secondWidth, onSecondTouch)}
    </View>
  );
}

export function TwoColumns({ narrow = 'stack', ...columns }: TwoColumnsProps) {
  return narrow === 'stack' ? <Stacked {...columns} /> : <Split {...columns} narrow={narrow} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  row: { flex: 1, flexDirection: 'row' },
  across: { flexDirection: 'row' },
  still: { flexGrow: 0, flexShrink: 0 },
  hidden: { ...StyleSheet.absoluteFillObject, opacity: 0 },
});
