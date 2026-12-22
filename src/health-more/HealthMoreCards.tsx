// Me's two cards for More from Health (US-210), shown only to the person: "From Apple Health" (or
// Health Connect) with steps, how far a session went, sleep and resting heart rate, each asked for
// on its own; and "Since you stopped", the last seven days beside the two weeks before the season
// (the current one once begun, else the latest begun: memory.ts).
// Nothing is drawn on a phone without a store that can be read. How far a session went shows only
// while workouts are read from Health (Settings), as it is read for those workouts. Today, This week
// and This month switch what is charted (charts.ts), once any kind has been asked for; a month of
// days is read only while it is on screen.

import { useState } from 'react';
import { View } from 'react-native';

import { FIRST_PERIOD, type Period } from '../charts/periods';
import { PeriodSwitch } from '../charts/PeriodSwitch';
import { isReading } from '../health/memory';
import { STORE_NAME } from '../health/strings';
import { useHealthMemory, useHealthPort } from '../health/use-health';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Card, Text } from '../ui';
import { KindRow } from './KindRow';
import { MORE_KINDS, type SeasonSeen } from './memory';
import type { Reading } from './reading';
import { HEALTH_CHART_COPY, MORE_COPY, SINCE_COPY } from './strings';
import { useBegunStart, useMoreAvailable, useMoreReadings } from './use-health-more';
import { sinceLines, sinceTitle, type Readings } from './words';

function SinceCard(props: {
  readonly readings: Readings;
  readonly doingDry: boolean;
  readonly store: string;
}) {
  const { spacing } = useTokens();
  const lines = sinceLines(props.readings);
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {sinceTitle(props.doingDry)}
        </Text>
        {lines.length === 0 ? (
          <Text level={5} tone="muted">
            {SINCE_COPY.notYet}
          </Text>
        ) : (
          lines.map((line) => (
            <Text key={line} level={4}>
              {line}
            </Text>
          ))
        )}
        {lines.length === 0 ? null : (
          <Text level={5} tone="muted">
            {SINCE_COPY.foot(props.store)}
          </Text>
        )}
        <WhoSees seen="you" />
      </View>
    </Card>
  );
}

const asked = (reading: Reading | undefined) => reading !== undefined && reading.state !== 'ask';

/** The switch over the charts, with the days it draws in words under it. */
function PeriodPick(props: {
  readonly period: Period;
  readonly onChange: (period: Period) => void;
}) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <PeriodSwitch
        value={props.period}
        onChange={props.onChange}
        accessibilityLabel={HEALTH_CHART_COPY.period}
      />
      <Text level={5} tone="muted">
        {HEALTH_CHART_COPY.spans[props.period]}
      </Text>
    </View>
  );
}

export function HealthMoreCards(props: { readonly season: SeasonSeen | null }) {
  const { spacing } = useTokens();
  const doingDry = useMe().data?.targets?.dry ?? true;
  const port = useHealthPort();
  const available = useMoreAvailable();
  const workoutsRead = isReading(useHealthMemory());
  const kinds = MORE_KINDS.filter((kind) => kind !== 'distance' || workoutsRead);
  const seasonStartsOn = useBegunStart(props.season);
  const [period, setPeriod] = useState<Period>(FIRST_PERIOD);
  const readings = useMoreReadings(kinds, seasonStartsOn, period === 'month');
  if (available !== 'available') return null;
  const store = STORE_NAME[port.source];
  const sinceShown = asked(readings.sleep) || asked(readings.restingHeart);
  return (
    <>
      <Card>
        <View style={{ gap: spacing.space3 }}>
          <Text variant="title" level={4} accessibilityRole="header">
            {MORE_COPY.title(store)}
          </Text>
          {kinds.some((kind) => asked(readings[kind])) ? (
            <PeriodPick period={period} onChange={setPeriod} />
          ) : null}
          {kinds.map((kind) => (
            <KindRow
              key={kind}
              kind={kind}
              period={period}
              reading={readings[kind] ?? { state: 'ask' }}
              store={store}
              source={port.source}
            />
          ))}
          <Text level={5} tone="muted">
            {MORE_COPY.kept[port.source]}
          </Text>
          <WhoSees seen="you" />
        </View>
      </Card>
      {sinceShown && seasonStartsOn !== null ? (
        <SinceCard readings={readings} doingDry={doingDry} store={store} />
      ) : null}
    </>
  );
}
