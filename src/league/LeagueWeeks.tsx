// The league week by week (PRD-004 US-409): a line a team out of 14 with a crown over each week's
// winner, the group's own drawn strongest, and under it the week picked (until one is, the latest with a score),
// team by team, with "No score yet" where there is none and the crown said in words. A week with no
// score breaks the line; nothing says why. The chart reads whole to VoiceOver and TalkBack and moves
// week by week (src/charts).

import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { CrownMark } from '../boards/CrownMark';
import { Legend } from '../charts/Legend';
import { LineChart, type ChartLine } from '../charts/LineChart';
import { raceFrame } from '../charts/race-ends-model';
import { useRivalColour } from '../charts/rival-colour';
import { CHART_COPY } from '../charts/strings';
import { initialOf } from '../lib/words';
import { useRoles, useTokens } from '../styles/theme';
import { Card, Text } from '../ui';
import { WEEK_MOST, type League } from './schemas';
import { LEAGUE_COPY } from './strings';
import {
  chartPicked,
  chartSummary,
  crownsAt,
  weekNumber,
  weekScores,
  weeksOf,
  weekTitle,
  weekToShow,
  type WeekScore,
} from './view';

const NAME_LINES = 2;

function useLines(league: League, circles: boolean): readonly ChartLine[] {
  const roles = useRoles();
  const rival = useRivalColour();
  return league.teams.map((team) => ({
    key: team.teamId,
    values: team.weeks.map((each) => each.score),
    colour: team.you ? roles.session : rival(team.name),
    strong: team.you,
    initial: circles ? initialOf(team.name) : undefined,
  }));
}

function ScoreRow({ row }: { readonly row: WeekScore }) {
  const { spacing } = useTokens();
  return (
    <View
      accessible
      accessibilityLabel={row.label}
      style={[styles.line, { gap: spacing.space3, paddingVertical: spacing.space1 }]}
    >
      <View style={styles.grow}>
        <Text level={4} weight={row.you ? 700 : 500} numberOfLines={NAME_LINES}>
          {row.name}
        </Text>
        {row.crown ? (
          <View style={[styles.line, { gap: spacing.space1 }]}>
            <CrownMark />
            <Text level={5} tone="accent" weight={600}>
              {LEAGUE_COPY.tookCrown}
            </Text>
          </View>
        ) : null}
      </View>
      <Text variant="mono" tone={row.score === null ? 'muted' : 'default'}>
        {row.shown}
      </Text>
    </View>
  );
}

function Drawn({ league, weeks }: { readonly league: League; readonly weeks: readonly string[] }) {
  const { spacing } = useTokens();
  const [selected, setSelected] = useState<number | null>(null);
  const frame = raceFrame(league.teams.length, useWindowDimensions().fontScale);
  const lines = useLines(league, frame.circles);
  const at = selected === null ? null : Math.min(selected, weeks.length - 1);
  const shown = (at === null ? undefined : weeks[at]) ?? weekToShow(league);
  return (
    <View style={{ gap: spacing.space3 }}>
      <LineChart
        lines={lines}
        labels={weeks.map((week) => CHART_COPY.weekShort(weekNumber(league, week)))}
        height={frame.height}
        fixedTop={WEEK_MOST}
        crowns={crownsAt(league)}
        pick={{ selected: at, onSelect: setSelected }}
        summary={chartSummary(league)}
        picked={at === null ? null : chartPicked(league, shown)}
      />
      <Legend
        items={league.teams.map((team, index) => ({
          label: team.name,
          colour: lines[index]?.colour ?? '',
          shape: team.you ? 'line' : 'dot',
          initial: lines[index]?.initial,
        }))}
      />
      <Text level={4} weight={600} accessibilityRole="header">
        {weekTitle(league, shown)}
      </Text>
      <View>
        {weekScores(league, shown).map((row) => (
          <ScoreRow key={row.teamId} row={row} />
        ))}
      </View>
      {weeks.length > 1 ? (
        <Text level={5} tone="muted">
          {LEAGUE_COPY.chartHint}
        </Text>
      ) : null}
    </View>
  );
}

export function LeagueWeeks({ league }: { readonly league: League }) {
  const { spacing } = useTokens();
  const weeks = league.state === 'before' ? [] : weeksOf(league);
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {LEAGUE_COPY.weeks}
        </Text>
        {weeks.length === 0 ? (
          <Text level={4} tone="muted">
            {LEAGUE_COPY.weeksNone}
          </Text>
        ) : (
          <Drawn league={league} weeks={weeks} />
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1, minWidth: 0 },
});
