// The league's table (PRD-004 US-409): a row a team in the server's order, its rank, its name
// (another group's own words, wrapped to two lines and cut there), its crowns with the mark, and a
// thin bar with the total at its end. The group's own row is marked in words ("Your group") as well
// as by the look's fill. Another team's row opens what can be done about it (TeamSheet.tsx). Each
// row is one element to VoiceOver and TalkBack. Before the first week there is no order and no
// figure: names only.

import { Pressable, StyleSheet, View } from 'react-native';

import { CrownMark } from '../boards/CrownMark';
import { StackBar } from '../charts/StackBar';
import { useRivalColour } from '../charts/rival-colour';
import { useRoles, useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { useWhoSees } from '../sharing/use-who-sees';
import { MIN_TOUCH } from '../ui/paint';
import { Card, Chip, Text } from '../ui';
import type { League } from './schemas';
import { LEAGUE_COPY } from './strings';
import { barMost, tableRows, type TableRow } from './view';

const NOTE_LEVEL = 5;
const NAME_LINES = 2;

function Notes({ row }: { readonly row: TableRow }) {
  const { spacing } = useTokens();
  if (!row.you && row.crowns === 0) return null;
  return (
    <View style={[styles.notes, { gap: spacing.space2 }]}>
      {row.you ? <Chip label={LEAGUE_COPY.yourTeam} /> : null}
      {row.crowns === 0 ? null : (
        <View style={[styles.line, { gap: spacing.space1 }]}>
          <CrownMark />
          <Text level={NOTE_LEVEL} tone="accent" weight={600}>
            {LEAGUE_COPY.crowns(row.crowns)}
          </Text>
        </View>
      )}
    </View>
  );
}

function Figures({ row, most }: { readonly row: TableRow; readonly most: number }) {
  const { spacing } = useTokens();
  const roles = useRoles();
  const rival = useRivalColour();
  if (row.rank === null) return null;
  const colour = row.you ? roles.session : rival(row.name);
  return (
    <View style={[styles.line, { gap: spacing.space3 }]}>
      <View style={styles.grow}>
        <StackBar most={most} parts={[{ key: 'total', value: row.total, colour }]} />
      </View>
      <Text variant="title" level={4}>
        {row.shown}
      </Text>
    </View>
  );
}

function RowBody({ row, most }: { readonly row: TableRow; readonly most: number }) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space1 }}>
      <View style={[styles.line, { gap: spacing.space3 }]}>
        {row.rank === null ? null : <Text variant="mono">{String(row.rank)}</Text>}
        <Text level={3} weight={row.you ? 700 : 600} numberOfLines={NAME_LINES} style={styles.grow}>
          {row.name}
        </Text>
      </View>
      <Notes row={row} />
      <Figures row={row} most={most} />
    </View>
  );
}

function Row(props: {
  readonly row: TableRow;
  readonly most: number;
  readonly onOpen: (teamId: string) => void;
}) {
  const { row, most } = props;
  const { radii, spacing } = useTokens();
  const roles = useRoles();
  const frame = [styles.row, { paddingVertical: spacing.space2, borderRadius: radii.chip }];
  if (row.you) {
    const fill = {
      backgroundColor: roles.yourRow,
      marginHorizontal: -spacing.space2,
      paddingHorizontal: spacing.space2,
    };
    return (
      <View accessible accessibilityLabel={row.label} style={[frame, fill]}>
        <RowBody row={row} most={most} />
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => props.onOpen(row.teamId)}
      accessibilityRole="button"
      accessibilityLabel={row.label}
      accessibilityHint={LEAGUE_COPY.rowHint}
      style={frame}
    >
      <RowBody row={row} most={most} />
    </Pressable>
  );
}

export function LeagueTable(props: {
  readonly league: League;
  /** Another team's row pressed: its sheet opens. */
  readonly onOpen: (teamId: string) => void;
}) {
  const { league } = props;
  const { spacing } = useTokens();
  const label = useWhoSees();
  const most = barMost(league);
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {LEAGUE_COPY.table}
        </Text>
        <WhoSees seen={label('league.teams')} />
        {tableRows(league).map((row) => (
          <Row key={row.teamId} row={row} most={most} onOpen={props.onOpen} />
        ))}
        <Text level={4} tone="muted">
          {LEAGUE_COPY.how}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center' },
  notes: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  grow: { flex: 1, minWidth: 0 },
});
