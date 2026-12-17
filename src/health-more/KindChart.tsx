// One health kind's chart under its figures on Me (charts.ts): bars for steps, km a week and sleep,
// a line for resting heart rate, with the usual range before the season shaded and said in words.
// Shown only to the person. A touch, a drag or VoiceOver's swipe picks a day or a week, said in
// words under the chart.

import { useState } from 'react';
import { View } from 'react-native';

import { BarChart } from '../charts/BarChart';
import { Legend } from '../charts/Legend';
import { LineChart } from '../charts/LineChart';
import type { MoreKind } from '../health/types';
import { useRoles, useTokens } from '../styles/theme';
import { Text } from '../ui';
import type { KindChart as Chart } from './charts';
import { HEALTH_CHART_COPY } from './strings';

const HEIGHT = 120;
const SLEEPY: readonly MoreKind[] = ['sleep', 'restingHeart'];

function useColours(kind: MoreKind) {
  const roles = useRoles();
  const { colours } = useTokens();
  return {
    colour: SLEEPY.includes(kind) ? roles.dry : roles.session,
    band: colours.mutedForeground,
  };
}

export function KindChart({ kind, chart }: { readonly kind: MoreKind; readonly chart: Chart }) {
  const { spacing } = useTokens();
  const { colour, band: bandColour } = useColours(kind);
  const [selected, setSelected] = useState<number | null>(null);
  const at = selected === null ? null : Math.min(selected, chart.values.length - 1);
  const picked = at === null ? null : (chart.points[at] ?? null);
  const band = chart.band === null ? null : { ...chart.band, colour: bandColour };
  const pick = { selected: at, onSelect: setSelected };
  const common = {
    labels: chart.labels,
    height: HEIGHT,
    band,
    pick,
    summary: chart.summary,
    picked,
    hint: chart.hint,
  };
  const hint = kind === 'distance' ? HEALTH_CHART_COPY.pickHintWeeks : HEALTH_CHART_COPY.pickHint;
  return (
    <View style={{ gap: spacing.space2 }}>
      {chart.shape === 'bars' ? (
        <BarChart {...common} values={chart.values} colour={colour} marked={chart.marked} />
      ) : (
        <LineChart
          {...common}
          lines={[{ key: kind, values: chart.values, colour, strong: true }]}
        />
      )}
      {chart.bandWords === null ? null : (
        <>
          <Legend
            items={[{ label: HEALTH_CHART_COPY.bandLegend, colour: bandColour, shape: 'square' }]}
          />
          <Text level={5} tone="muted">
            {chart.bandWords}
          </Text>
        </>
      )}
      <Text variant="mono" tone="muted">
        {picked ?? hint}
      </Text>
    </View>
  );
}
