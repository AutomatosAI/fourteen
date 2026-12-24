// The season race on Boards: one line a person on the board, week by week, by week score (0 to 14)
// or by the season's total through each week, with a crown on each week's holders and the person's
// own line drawn strongest. A touch, a drag or VoiceOver's swipe picks a week; its figures are said
// under the chart in words. Every figure is the server's (race.ts). A first week, or a group of one,
// says so plainly.

import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { LineChart, type ChartLine } from '../charts/LineChart';
import { raceFrame } from '../charts/race-ends-model';
import { useRivalColour } from '../charts/rival-colour';
import { Legend } from '../charts/Legend';
import { CHART_COPY } from '../charts/strings';
import { initialOf } from '../lib/words';
import { useRoles, useTokens } from '../styles/theme';
import { Card, SegmentedControl, Text } from '../ui';
import { raceOf, racePicked, raceSummary, WEEK_TOP, type Race, type RaceMode } from './race';
import type { Boards } from './schemas';
import { CHART_WORDS } from './strings';

const MODES = [
  { value: 'week', label: CHART_WORDS.raceWeek },
  { value: 'total', label: CHART_WORDS.raceTotal },
] as const;

/** Each line's initial, from the person's own name and never from "You". */
function initialsOf(boards: Boards): ReadonlyMap<string, string> {
  return new Map(boards.people.map((each) => [each.memberId, initialOf(each.displayName)]));
}

function useLines(race: Race, initials: ReadonlyMap<string, string> | null): readonly ChartLine[] {
  const roles = useRoles();
  const rival = useRivalColour();
  return race.lines.map((line) => ({
    key: line.key,
    values: line.values,
    colour: line.you ? roles.session : rival(line.name),
    strong: line.you,
    initial: initials === null ? undefined : (initials.get(line.key) ?? initialOf(line.name)),
  }));
}

type DrawnProps = Readonly<{ race: Race; mode: RaceMode; initials: ReadonlyMap<string, string> }>;

function Drawn({ race, mode, initials }: DrawnProps) {
  const { spacing } = useTokens();
  const [selected, setSelected] = useState<number | null>(null);
  const frame = raceFrame(race.lines.length, useWindowDimensions().fontScale);
  const lines = useLines(race, frame.circles ? initials : null);
  const at = selected === null ? null : Math.min(selected, race.weeks.length - 1);
  const picked = at === null ? null : racePicked(race, at);
  return (
    <View style={{ gap: spacing.space3 }}>
      <LineChart
        lines={lines}
        labels={race.weeks.map(CHART_COPY.weekShort)}
        height={frame.height}
        fixedTop={mode === 'week' ? WEEK_TOP : undefined}
        crowns={race.crowns}
        pick={{ selected: at, onSelect: setSelected }}
        summary={raceSummary(race, mode)}
        picked={picked}
      />
      <Legend
        items={race.lines.map((line, index) => ({
          label: line.name,
          colour: lines[index]?.colour ?? '',
          shape: line.you ? 'line' : 'dot',
          initial: lines[index]?.initial,
        }))}
      />
      <Text variant="mono" tone="muted">
        {picked ?? CHART_WORDS.raceFigures}
      </Text>
      {race.lines.length === 1 ? (
        <Text level={4} tone="muted">
          {CHART_WORDS.raceAlone}
        </Text>
      ) : null}
    </View>
  );
}

type RaceCardProps = Readonly<{
  boards: Boards;
  /** By week score, or by the season's total: the screen's to hold. */
  mode: RaceMode;
  onMode: (mode: RaceMode) => void;
}>;

export function RaceCard({ boards, mode, onMode }: RaceCardProps) {
  const { spacing } = useTokens();
  const race = raceOf(boards, mode);
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {CHART_WORDS.raceTitle}
        </Text>
        {race === null ? (
          <Text level={4} tone="muted">
            {CHART_WORDS.raceEmpty}
          </Text>
        ) : (
          <>
            <SegmentedControl
              options={MODES}
              value={mode}
              onChange={onMode}
              accessibilityLabel={CHART_WORDS.raceMode}
            />
            <Drawn race={race} mode={mode} initials={initialsOf(boards)} />
          </>
        )}
      </View>
    </Card>
  );
}
