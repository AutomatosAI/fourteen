// This week, split, on Boards: a bar a person on the score board (the person always), its three
// parts laid end to end out of 14: dry days (up to 7), check-in days (up to 5) and the target met
// (2, drawn hollow). Each part is named in the legend by its own shape, and in words on its row, so
// colour never tells them apart alone. Every figure is the server's week point (race.ts splitOf).
// The group's two target bars sit under it, from Today (the same bars, the same server numbers).

import { View } from 'react-native';

import { Legend } from '../charts/Legend';
import { StackBar } from '../charts/StackBar';
import { useRoles, useTokens } from '../styles/theme';
import { TargetBar } from '../today/TargetBar';
import { GROUP_TODAY_COPY } from '../today/strings';
import { useToday } from '../today/use-today';
import { Card, Text } from '../ui';
import { splitLabel, splitOf, type SplitRow } from './race';
import type { Boards } from './schemas';
import { CHART_WORDS } from './strings';

const OUT_OF = 14;

function Row({ row }: { readonly row: SplitRow }) {
  const { spacing } = useTokens();
  const roles = useRoles();
  const { dryDays, checkIns, target } = row.points;
  return (
    <View accessible accessibilityLabel={splitLabel(row)} style={{ gap: spacing.space1 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.space2 }}>
        <Text level={4} weight={row.you ? 700 : 600} numberOfLines={1}>
          {row.name}
        </Text>
        <Text variant="mono">{CHART_WORDS.splitFigures(row.score, row.outOf)}</Text>
      </View>
      <StackBar
        most={OUT_OF}
        parts={[
          { key: 'dry', value: dryDays, colour: roles.dry },
          { key: 'checkIns', value: checkIns, colour: roles.session },
          { key: 'target', value: target, colour: roles.crown, hollow: true },
        ]}
      />
      <Text variant="mono" tone="muted">
        {CHART_WORDS.splitParts(dryDays, checkIns, target)}
      </Text>
    </View>
  );
}

export function SplitCard({ boards }: { readonly boards: Boards }) {
  const { spacing } = useTokens();
  const roles = useRoles();
  const rows = splitOf(boards);
  const week = boards.week?.number ?? 1;
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {CHART_WORDS.splitTitle(week)}
        </Text>
        {rows.length === 0 ? (
          <Text level={4} tone="muted">
            {CHART_WORDS.splitEmpty}
          </Text>
        ) : (
          <>
            <Legend
              items={[
                { label: CHART_WORDS.splitDry, colour: roles.dry, shape: 'square' },
                { label: CHART_WORDS.splitCheckIns, colour: roles.session, shape: 'dot' },
                { label: CHART_WORDS.splitTarget, colour: roles.crown, shape: 'ring' },
              ]}
            />
            {rows.map((row) => (
              <Row key={row.key} row={row} />
            ))}
          </>
        )}
      </View>
    </Card>
  );
}

/** The group's two target bars, as Today draws them; nothing for a group of one or before Today loads. */
export function GroupTargetCard() {
  const { spacing } = useTokens();
  const today = useToday().data;
  if (today === undefined || today.group.people <= 1) return null;
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {CHART_WORDS.targetTitle}
        </Text>
        <TargetBar name={GROUP_TODAY_COPY.sessions} bar={today.group.sessions} counts="session" />
        <TargetBar name={GROUP_TODAY_COPY.dryDays} bar={today.group.dryDays} counts="dry" />
      </View>
    </Card>
  );
}
