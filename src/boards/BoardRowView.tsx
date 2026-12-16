// One row of a board (C-12, C-20): the server's rank, the initial, the name with its notes (the
// crown with its words, "You", the season's crowns, most improved and by how much), and the value.
// One element to VoiceOver and TalkBack, read by board-view.ts's rowLabel. Under the ranked rows, a
// person who does not share the board's figure: no rank, and "Not sharing" where the value would be.
// Your own row has the look's fill behind it (clear in Classic) as well as its "You"; each initial
// sits on one of the six initials fills (src/ui/avatar-fill.ts).

import { StyleSheet, View } from 'react-native';

import { initialOf } from '../lib/words';
import { useRoles, useTokens } from '../styles/theme';
import { avatarRole } from '../ui/avatar-fill';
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
  const { radii, spacing } = useTokens();
  const roles = useRoles();
  const label = pinned ? `${rowLabel(row)}. ${BOARDS_COPY.pinned}` : rowLabel(row);
  // the fill reaches past the row's edges by what it pads inside, so nothing moves
  const yours = row.you
    ? {
        backgroundColor: roles.yourRow,
        borderRadius: radii.chip,
        marginHorizontal: -spacing.space2,
        paddingHorizontal: spacing.space2,
      }
    : null;
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[styles.row, { gap: spacing.space3, paddingVertical: spacing.space2 }, yours]}
    >
      <Text variant="mono" style={styles.rank}>
        {String(row.rank)}
      </Text>
      <View style={[styles.disc, { backgroundColor: roles[avatarRole(row.name, row.you)] }]}>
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
        {row.shown ?? String(row.value)}
      </Text>
    </View>
  );
}

/** Someone off this board because they do not share its figure: no rank, "Not sharing". */
export function NotSharingRowView({ row }: { readonly row: NotSharingRow }) {
  const { spacing } = useTokens();
  const roles = useRoles();
  return (
    <View
      accessible
      accessibilityLabel={notSharingLabel(row)}
      style={[styles.row, { gap: spacing.space3, paddingVertical: spacing.space2 }]}
    >
      <View style={styles.rank} />
      <View style={[styles.disc, { backgroundColor: roles[avatarRole(row.name, row.you)] }]}>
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
