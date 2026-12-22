// Your week (C-08): the server's week score in the dot numerals, out of the server's number, the
// legend, the week by day, then the dry streak in words (only for a person doing dry days) and the
// way to check in by hand, or to take today's check-in back. Which shows comes from Today's
// checkInDays only (check-in.ts checkInActions): Check in while a day takes a check-in and has none,
// Take back while today takes one. The score, the week by day and the streak each say who sees
// them, from the person's switches (src/sharing/use-who-sees.ts). While today takes its check-in,
// a photo can go on it or come off it (CheckInPhotoRow.tsx, US-209).

import { StyleSheet, View } from 'react-native';

import { useWhoSees } from '../sharing/use-who-sees';
import { useRoles, useTokens } from '../styles/theme';
import { Button, Card, Divider, Text } from '../ui';
import { Arrives } from './Arrives';
import { checkInActions } from './check-in';
import { CheckInPhotoRow } from './CheckInPhotoRow';
import { DotNumber } from './DotNumber';
import type { Today, Week } from './schemas';
import { STREAK_COPY, WEEK_COPY } from './strings';
import { gridLabels, weekColumns } from './week-view';
import { WeekGrid, WeekLegend } from './WeekGrid';
import { WhoSees } from './WhoSees';
import { streakWords } from './words';

const SCORE_PITCH = 9;
const LINE_LEVEL = 3;

export type WeekCardProps = {
  readonly today: Today;
  readonly week: Week;
  readonly onCheckIn: () => void;
  readonly onTakeBack: () => void;
  readonly takingBack: boolean;
};

function Score({ week, doing }: { readonly week: Week; readonly doing: boolean }) {
  const { spacing } = useTokens();
  return (
    <View style={[styles.row, styles.between, { gap: spacing.space3 }]}>
      <View style={[styles.row, styles.bottom, { gap: spacing.space3 }]}>
        <Arrives as="score" name={String(week.score)}>
          <DotNumber
            value={week.score}
            pitch={SCORE_PITCH}
            accessibilityLabel={WEEK_COPY.scoreLabel(week.score, week.outOf)}
          />
        </Arrives>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text variant="title" level={3} tone="muted">
            {WEEK_COPY.outOf(week.outOf)}
          </Text>
          <Text level={LINE_LEVEL} weight={600}>
            {WEEK_COPY.score}
          </Text>
        </View>
      </View>
      <WeekLegend doing={doing} />
    </View>
  );
}

function Streak({ today }: { readonly today: Today }) {
  const { spacing } = useTokens();
  const seen = useWhoSees();
  return (
    <View style={[styles.row, styles.between, { gap: spacing.space3 }]}>
      <Text level={LINE_LEVEL} style={styles.grow}>
        {`${STREAK_COPY.label} `}
        <Text level={LINE_LEVEL} weight={700}>
          {streakWords(today.dry.streak)}
        </Text>
      </Text>
      <WhoSees seen={seen('today.dry.streak')} />
    </View>
  );
}

function CheckInAction(props: WeekCardProps) {
  const { spacing } = useTokens();
  const actions = checkInActions(props.today.date, props.today.checkInDays, props.week.days);
  return (
    <View style={{ gap: spacing.space2 }}>
      {actions.checkedInToday ? (
        <View style={[styles.row, styles.between, { gap: spacing.space3 }]}>
          <Text level={LINE_LEVEL} weight={600}>
            {WEEK_COPY.checkedIn}
          </Text>
          {actions.takeBack ? (
            <Button
              label={WEEK_COPY.takeBack}
              variant="ghost"
              size="sm"
              onPress={props.onTakeBack}
              busy={props.takingBack}
            />
          ) : null}
        </View>
      ) : null}
      {actions.takeBack ? (
        <CheckInPhotoRow date={props.today.date} has={props.today.checkInPhoto !== null} />
      ) : null}
      {actions.checkIn ? (
        <Button label={WEEK_COPY.checkIn} variant="outline" onPress={props.onCheckIn} fullWidth />
      ) : null}
    </View>
  );
}

export function WeekCard(props: WeekCardProps) {
  const { spacing } = useTokens();
  const { weekCard } = useRoles();
  const { today, week } = props;
  const doing = today.dry.doing;
  const seen = useWhoSees();
  const labels = gridLabels(doing, seen('today.week.days.dry'), seen('today.week.days.session'));
  return (
    <Card style={{ backgroundColor: weekCard }}>
      <View style={{ gap: spacing.space3 }}>
        <View style={[styles.row, styles.between, { gap: spacing.space3 }]}>
          <Text variant="title" level={4} accessibilityRole="header">
            {WEEK_COPY.title}
          </Text>
          <WhoSees seen={seen('today.week.score')} />
        </View>
        <Score week={week} doing={doing} />
        <WeekGrid columns={weekColumns(week)} doing={doing} />
        <View style={{ gap: spacing.space1 }}>
          {labels.map((label) => (
            <WhoSees key={label.what ?? 'all'} seen={label.seen} what={label.what} />
          ))}
        </View>
        {doing ? (
          <>
            <Divider />
            <Streak today={today} />
          </>
        ) : null}
        <CheckInAction {...props} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  between: { justifyContent: 'space-between' },
  bottom: { alignItems: 'flex-end' },
  grow: { flex: 1 },
});
