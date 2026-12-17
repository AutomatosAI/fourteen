// Me's progress cards (progress.ts): Your weeks, a bar a week of the season (out of 14, this week
// drawn full and its label bold), and Your bests as tiles. Shown only to the person, whether or
// not they share with the group. Each figure is the server's.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BarChart } from '../charts/BarChart';
import { CHART_COPY } from '../charts/strings';
import { useBoards } from '../boards/use-boards';
import { WEEK_TOP } from '../boards/race';
import { useRoles, useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Card, Text } from '../ui';
import { bestsOf, weekPicked, yourWeeksOf, type YourWeeks } from './progress';
import { PROGRESS_COPY } from './strings';

const HEIGHT = 150;

function WeeksChart({ chart }: { readonly chart: YourWeeks }) {
  const roles = useRoles();
  const { spacing } = useTokens();
  const [selected, setSelected] = useState<number | null>(null);
  const at = selected === null ? null : Math.min(selected, chart.weeks.length - 1);
  const picked = at === null ? null : weekPicked(chart, at);
  return (
    <View style={{ gap: spacing.space2 }}>
      <BarChart
        values={chart.values}
        labels={chart.weeks.map(CHART_COPY.weekShort)}
        colour={roles.session}
        height={HEIGHT}
        marked={chart.marked}
        fixedTop={WEEK_TOP}
        pick={{ selected: at, onSelect: setSelected }}
        summary={chart.summary}
        picked={picked}
      />
      <Text variant="mono" tone="muted">
        {picked ?? PROGRESS_COPY.weeksHint}
      </Text>
    </View>
  );
}

export function ProgressCards({ doingDry }: { readonly doingDry: boolean }) {
  const { spacing } = useTokens();
  const boards = useBoards().data;
  const chart = yourWeeksOf(boards);
  const bests = bestsOf(boards, doingDry);
  if (boards === undefined) return null;
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {PROGRESS_COPY.weeksTitle}
        </Text>
        {chart === null ? (
          <Text level={4} tone="muted">
            {PROGRESS_COPY.weeksEmpty}
          </Text>
        ) : (
          <WeeksChart chart={chart} />
        )}
        {bests.length === 0 ? null : (
          <>
            <Text level={4} weight={600} accessibilityRole="header">
              {PROGRESS_COPY.bestsTitle}
            </Text>
            <View style={[styles.tiles, { gap: spacing.space2 }]}>
              {bests.map((best) => (
                <View
                  key={best.key}
                  accessible
                  accessibilityLabel={`${best.label}: ${best.value}`}
                  style={styles.tile}
                >
                  <Text variant="title" level={3}>
                    {best.value}
                  </Text>
                  <Text level={5} tone="muted">
                    {best.label}
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}
        <WhoSees seen="you" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { flexGrow: 1, flexBasis: '45%' },
});
