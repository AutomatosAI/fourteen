// The season's end (C-20; US-111): once the season has ended and its last week is final, Boards
// shows the final table, the season's crowns, who owes the forfeit and the two bars, met or not,
// all from the boards' `end` and the server's season board. "Start February" is a later wave's:
// not drawn.

import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Card, Divider, Text } from '../ui';
import { TargetBar } from '../today/TargetBar';
import { WhoSees } from '../today/WhoSees';
import { rowsOf } from './board-view';
import { BoardRowView } from './BoardRowView';
import type { Boards, End } from './schemas';
import {
  crownHolders,
  crownLines,
  crownsTitle,
  endTitle,
  endsOnLine,
  finalTableLine,
  metWords,
  owesLine,
} from './season-end';
import { SEASON_END_COPY } from './strings';

const LINE_LEVEL = 4;

function Crowns({ boards }: { readonly boards: Boards }) {
  const { spacing } = useTokens();
  const holders = crownHolders(boards);
  const lines = crownLines(boards);
  if (holders.length === 0 && lines.length === 0) return null;
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text variant="title" level={4} accessibilityRole="header">
        {crownsTitle(boards.season)}
      </Text>
      {holders.map((holder) => (
        <View key={holder.memberId} style={[styles.row, { gap: spacing.space3 }]}>
          <Text level={LINE_LEVEL} weight={600} style={styles.grow}>
            {holder.name}
          </Text>
          <Text level={LINE_LEVEL} tone="muted">
            {holder.words}
          </Text>
        </View>
      ))}
      {lines.map((line) => (
        <Text key={line} level={5} tone="muted">
          {line}
        </Text>
      ))}
    </View>
  );
}

function Forfeit({ boards, end }: { readonly boards: Boards; readonly end: End }) {
  const { spacing } = useTokens();
  const owes = owesLine(boards, end);
  return (
    <View style={{ gap: spacing.space2 }}>
      {owes === null ? null : (
        <Text variant="title" level={4}>
          {owes}
        </Text>
      )}
      {end.forfeit === null ? null : <Text level={LINE_LEVEL}>{end.forfeit}</Text>}
      <Text level={5} tone="muted">
        {SEASON_END_COPY.agreed}
      </Text>
    </View>
  );
}

export function SeasonEnd({ boards, end }: { readonly boards: Boards; readonly end: End }) {
  const { spacing } = useTokens();
  const rows = rowsOf(boards, 'season', 'score');
  return (
    <View style={{ gap: spacing.space3 }}>
      <View style={{ gap: spacing.space1 }}>
        <Text variant="eyebrow" tone="muted">
          {endsOnLine(boards.season)}
        </Text>
        <Text variant="title" level={1} accessibilityRole="header">
          {endTitle(boards.season)}
        </Text>
      </View>
      <Card>
        <View style={{ gap: spacing.space2 }}>
          <View style={[styles.row, styles.between, { gap: spacing.space3 }]}>
            <Text level={5} tone="muted" style={styles.grow}>
              {finalTableLine(boards.season)}
            </Text>
            <WhoSees seen="group" />
          </View>
          {rows.map((row) => (
            <BoardRowView key={row.memberId} row={row} />
          ))}
        </View>
      </Card>
      <Card>
        <View style={{ gap: spacing.space4 }}>
          <Crowns boards={boards} />
          <Divider />
          <Forfeit boards={boards} end={end} />
        </View>
      </Card>
      <Card>
        <View style={{ gap: spacing.space4 }}>
          <TargetBar
            name={SEASON_END_COPY.sessions}
            bar={end.sessions}
            counts="session"
            note={metWords(end.sessions.met)}
          />
          <TargetBar
            name={SEASON_END_COPY.dryDays}
            bar={end.dryDays}
            counts="dry"
            note={metWords(end.dryDays.met)}
          />
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  between: { justifyContent: 'space-between' },
  grow: { flex: 1 },
});
