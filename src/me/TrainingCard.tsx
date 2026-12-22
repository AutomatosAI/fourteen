// Your training (training.ts): a switch between today, this week and this month over the person's
// sessions by kind, each a ring with its count in the middle and its words under it. This week also
// has the week score as a ring of dots with the same score in words beside it, and the seven days
// as a strip with today boxed. The rings grow with the person's text size. Each figure says who sees it.

import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { DayStrip } from '../charts/DayStrip';
import { DotRing } from '../charts/DotRing';
import { FIRST_PERIOD, type Period } from '../charts/periods';
import { PeriodSwitch } from '../charts/PeriodSwitch';
import { ProgressRing } from '../charts/ProgressRing';
import { useWhoSees } from '../sharing/use-who-sees';
import { useRoles, useTokens } from '../styles/theme';
import { DayStates } from '../today/DayStates';
import type { Today, Week } from '../today/schemas';
import { DAY_STATE_COPY, WEEK_COPY } from '../today/strings';
import { WhoSees } from '../today/WhoSees';
import { Card, Text } from '../ui';
import { TRAINING_COPY } from './strings';
import { rangeFor, trainingDays, trainingOf, type Ring } from './training';
import { useMyDays } from './use-my-days';

const SCORE_RING = 148;
const RING = 72;
const RING_STROKE = 7;
/** The most a ring grows with the text in it. */
const GROWS_TO = 2;

function RingTile({ ring }: { readonly ring: Ring }) {
  const { spacing } = useTokens();
  const { session } = useRoles();
  const { fontScale } = useWindowDimensions();
  const size = RING * Math.min(Math.max(fontScale, 1), GROWS_TO);
  return (
    <View
      accessible
      accessibilityLabel={ring.says}
      style={[styles.tile, { minWidth: size, gap: spacing.space1 }]}
    >
      <ProgressRing
        name={ring.key}
        share={ring.share}
        size={size}
        stroke={RING_STROKE}
        colour={session}
      >
        <Text variant="title" level={3} fit style={{ maxWidth: size - RING_STROKE * 4 }}>
          {ring.figure}
        </Text>
      </ProgressRing>
      <Text level={5} weight={600}>
        {ring.label}
      </Text>
      <Text level={5} tone="muted">
        {ring.words}
      </Text>
    </View>
  );
}

/** The week's score as dots, with the same score in words beside it. */
function Score({ week }: { readonly week: Week }) {
  const { spacing } = useTokens();
  const seen = useWhoSees();
  return (
    <View style={[styles.row, { gap: spacing.space4 }]}>
      <DotRing
        score={week.score}
        outOf={week.outOf}
        size={SCORE_RING}
        accessibilityLabel={WEEK_COPY.scoreLabel(week.score, week.outOf)}
      />
      <View style={[styles.grow, { gap: spacing.space1 }]}>
        <Text level={4} weight={600}>
          {WEEK_COPY.score}
        </Text>
        <Text variant="title" level={3}>
          {TRAINING_COPY.of(week.score, week.outOf)}
        </Text>
        <WhoSees seen={seen('today.week.score')} />
      </View>
    </View>
  );
}

function Rings({ period, today }: { readonly period: Period; readonly today: Today }) {
  const { spacing } = useTokens();
  const days = useMyDays(rangeFor(period, today));
  if (days.data === undefined) {
    return <DayStates query={days} loading={DAY_STATE_COPY.loadingMonth} />;
  }
  const training = trainingOf(period, today, days.data);
  const words = training.empty ?? training.note;
  return (
    <>
      {training.rings.length === 0 ? null : (
        <View style={[styles.rings, { gap: spacing.space4 }]}>
          {training.rings.map((ring) => (
            <RingTile key={ring.key} ring={ring} />
          ))}
        </View>
      )}
      {words === null ? null : (
        <Text level={4} tone="muted">
          {words}
        </Text>
      )}
    </>
  );
}

function Labels({ period }: { readonly period: Period }) {
  const { spacing } = useTokens();
  const seen = useWhoSees();
  if (period !== 'week') return <WhoSees seen={seen('days.session')} />;
  return (
    <View style={{ gap: spacing.space1 }}>
      <WhoSees seen={seen('days.session')} what={TRAINING_COPY.sessions} />
      <WhoSees seen={seen('today.week.sessions.target')} what={TRAINING_COPY.target} />
    </View>
  );
}

export function TrainingCard({ today }: { readonly today: Today }) {
  const { spacing } = useTokens();
  const [period, setPeriod] = useState<Period>(FIRST_PERIOD);
  const week = period === 'week' ? today.week : null;
  return (
    <Card>
      <View style={{ gap: spacing.space4 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {TRAINING_COPY.title}
        </Text>
        <PeriodSwitch
          value={period}
          onChange={setPeriod}
          accessibilityLabel={TRAINING_COPY.period}
        />
        {week === null ? null : (
          <>
            {week.outOf > 0 ? <Score week={week} /> : null}
            <DayStrip
              days={trainingDays(week, today.date)}
              accessibilityLabel={TRAINING_COPY.strip}
            />
          </>
        )}
        <Rings period={period} today={today} />
        <Labels period={period} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  grow: { flexGrow: 1, flexShrink: 1 },
  rings: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { alignItems: 'center' },
});
