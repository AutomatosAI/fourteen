// One row of a board (C-12, C-20): the server's rank, the initial, the name with its notes (the
// crown with its words, "You", the season's crowns, most improved and by how much), and the value.
// One element to VoiceOver and TalkBack, read by board-view.ts's rowLabel. Under the ranked rows, a
// person who does not share the board's figure: no rank, and "Not sharing" where the value would be.

import { StyleSheet, View } from 'react-native';

import { initialOf } from '../lib/words';
import { useTokens } from '../styles/theme';
import { Chip, Text } from '../ui';
import {
  CROWN_WORDS,
  notSharingLabel,
  rowLabel,
  type BoardRow,
  type NotSharingRow,
} from './board-view';
import { CrownMark } from './CrownMark';
import { BOARDS_COPY } from './strings';

const DISC = 32;
const RANK_WIDTH = 24;
const NOTE_LEVEL = 5;

function Notes({ row }: { readonly row: BoardRow }) {
  const { spacing } = useTokens();
  return (
    <View style={[styles.notes, { gap: spacing.space2 }]}>
      {row.crown === null ? null : (
        <View style={[styles.row, { gap: spacing.space1 }]}>
          {row.crown === 'heldLast' ? null : <CrownMark />}
          <Text
            level={NOTE_LEVEL}
            tone={row.crown === 'heldLast' ? 'muted' : 'accent'}
            weight={600}
          >
            {CROWN_WORDS[row.crown]}
          </Text>
        </View>
      )}
      {row.you ? <Chip label={BOARDS_COPY.you} /> : null}
      {row.crowns === null ? null : (
        <Text level={NOTE_LEVEL} tone="muted">
          {row.crowns}
        </Text>
      )}
      {row.improved === null ? null : (
        <Text level={NOTE_LEVEL} tone="muted">
          {`${BOARDS_COPY.mostImproved} · ${row.improved}`}
        </Text>
      )}
    </View>
  );
}

export function BoardRowView({
  row,
  pinned = false,
}: {
  readonly row: BoardRow;
  readonly pinned?: boolean;
}) {
  const { colours, spacing } = useTokens();
  const label = pinned ? `${rowLabel(row)}. ${BOARDS_COPY.pinned}` : rowLabel(row);
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[styles.row, { gap: spacing.space3, paddingVertical: spacing.space2 }]}
    >
      <Text variant="mono" style={styles.rank}>
        {String(row.rank)}
      </Text>
      <View style={[styles.disc, { backgroundColor: colours.secondary }]}>
        <Text level={NOTE_LEVEL} weight={700}>
          {initialOf(row.name)}
        </Text>
      </View>
      <View style={[styles.grow, { gap: spacing.space1 }]}>
        <Text level={3} weight={600} numberOfLines={1}>
          {row.name}
        </Text>
        <Notes row={row} />
        {pinned ? (
          <Text level={NOTE_LEVEL} tone="muted">
            {BOARDS_COPY.pinned}
          </Text>
        ) : null}
      </View>
      <Text variant="title" level={4}>
        {String(row.value)}
      </Text>
    </View>
  );
}

/** Someone off this board because they do not share its figure: no rank, "Not sharing". */
export function NotSharingRowView({ row }: { readonly row: NotSharingRow }) {
  const { colours, spacing } = useTokens();
  return (
    <View
      accessible
      accessibilityLabel={notSharingLabel(row)}
      style={[styles.row, { gap: spacing.space3, paddingVertical: spacing.space2 }]}
    >
      <View style={styles.rank} />
      <View style={[styles.disc, { backgroundColor: colours.secondary }]}>
        <Text level={NOTE_LEVEL} weight={700}>
          {initialOf(row.name)}
        </Text>
      </View>
      <View style={[styles.grow, { gap: spacing.space1 }]}>
        <Text level={3} weight={600} numberOfLines={1}>
          {row.name}
        </Text>
        {row.you ? <Chip label={BOARDS_COPY.you} /> : null}
      </View>
      <Text level={NOTE_LEVEL} tone="muted">
        {BOARDS_COPY.notSharing}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  notes: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  rank: { width: RANK_WIDTH, textAlign: 'center' },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1 },
});
