// Today (C-08, C-Android-08): from GET /v1/today only. The dry card, your week and the group, in
// that order; the season's start or end around them. Every number on it is the server's (R6).
// After a failed refresh it keeps what the phone holds under "Last updated …" with Try again, and
// an answer given meanwhile waits on the phone (use-dry-answer.ts). Below the group: the asks for
// the evening reminder and for Health, and a workout found in Health (TodayAsks.tsx). The pint
// button sits at the foot, outside the scroll, so it is in reach without scrolling (src/pint), and
// the next morning's follow-up comes first when it is waiting; both only for a person doing dry
// days (pint-shown.ts). A workout under way comes first of all ("Carry on"); after the week, the
// challenge, who's training and, outside a season, something to do (EveryDayCards.tsx).

import { useRouter } from 'expo-router';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { longDate, monthName, isWholeMonth } from '../lib/calendar';
import { localDateOf } from '../lib/local-day';
import { routes } from '../navigation/routes';
import { FollowUpCard } from '../pint/FollowUpCard';
import { PintBar } from '../pint/PintBar';
import { PLACE_COPY } from '../places/strings';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { Button, Card, Header, OutOfDateNote, Screen, Text, useToast } from '../ui';
import { CarryOnCard } from '../workouts/CarryOnCard';
import { CheckInSheet } from './CheckInSheet';
import { DayStates } from './DayStates';
import { dryCardOf, readOnSameDay } from './dry-card';
import { DryCard } from './DryCard';
import { EveryDayCards } from './EveryDayCards';
import { GroupTodayCard } from './GroupTodayCard';
import { showsFollowUp, showsPintButton } from './pint-shown';
import { TodayAsks } from './TodayAsks';
import type { Today } from './schemas';
import { DAY_STATE_COPY, OUT_OF_DATE_COPY, SEASON_TODAY_COPY, WEEK_COPY } from './strings';
import { useDryAnswer } from './use-dry-answer';
import { useNow, useTakeBack, useToday } from './use-today';
import { WeekCard } from './WeekCard';
import { dateLine, lastUpdatedLine } from './words';

function OutOfDate({ updatedAt, now, onRetry, dayGone }: OutOfDateProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      {dayGone ? (
        <OutOfDateNote words={OUT_OF_DATE_COPY.dayGone} />
      ) : (
        <OutOfDateNote words={OUT_OF_DATE_COPY.holds} />
      )}
      <Text level={5} tone="muted">
        {lastUpdatedLine(updatedAt, now)}
      </Text>
      <Button
        label={OUT_OF_DATE_COPY.tryAgain}
        icon={RefreshCw}
        variant="outline"
        size="sm"
        onPress={onRetry}
      />
    </View>
  );
}

type OutOfDateProps = {
  /** The read is from an earlier day: no answer is offered until a fresh one arrives. */
  readonly dayGone: boolean;
  readonly updatedAt: number;
  readonly now: number;
  readonly onRetry: () => void;
};

function SeasonNote({ today }: { readonly today: Today }) {
  const router = useRouter();
  const { spacing } = useTokens();
  if (today.season.state === 'running') return null;
  if (today.season.state === 'before') {
    return (
      <Card>
        <View style={{ gap: spacing.space2 }}>
          <Text variant="title" level={4}>
            {SEASON_TODAY_COPY.before(longDate(today.season.startsOn))}
          </Text>
          <Text level={4} tone="muted">
            {SEASON_TODAY_COPY.beforeNote}
          </Text>
        </View>
      </Card>
    );
  }
  const title = isWholeMonth(today.season)
    ? SEASON_TODAY_COPY.endedMonth(monthName(today.season.startsOn))
    : SEASON_TODAY_COPY.endedSeason;
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4}>
          {title}
        </Text>
        <Text level={4} tone="muted">
          {SEASON_TODAY_COPY.endedNote}
        </Text>
        <Button
          label={SEASON_TODAY_COPY.seeBoards}
          variant="outline"
          onPress={() => router.navigate(routes.boards)}
        />
      </View>
    </Card>
  );
}

function TodayBody({ today, now, fresh, freshAt, readAt }: BodyProps) {
  const { spacing } = useTokens();
  const toast = useToast();
  const answering = useDryAnswer(fresh, freshAt);
  const takeBack = useTakeBack();
  const [changing, setChanging] = useState<string | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const card = dryCardOf({
    today,
    nowMs: now,
    readAtMs: readAt,
    waiting: answering.waiting,
    changing,
  });
  const onTakeBack = () =>
    takeBack.mutate(today.date, {
      onSuccess: () => toast.show(WEEK_COPY.takenBack),
      onError: () => toast.show(WEEK_COPY.takeBackFailed),
    });
  return (
    <View style={{ gap: spacing.space3 }}>
      <CarryOnCard />
      <FollowUpCard waiting={showsFollowUp(today)} />
      <SeasonNote today={today} />
      <DryCard card={card} today={today} answering={answering} onChange={setChanging} />
      {today.week === null ? null : (
        <WeekCard
          today={today}
          week={today.week}
          onCheckIn={() => setCheckingIn(true)}
          onTakeBack={onTakeBack}
          takingBack={takeBack.isPending}
        />
      )}
      <EveryDayCards today={today} now={now} readAt={readAt} />
      <GroupTodayCard today={today} />
      <TodayAsks today={today} now={now} fresh={fresh} freshAt={freshAt} />
      <CheckInSheet
        visible={checkingIn}
        onClose={() => setCheckingIn(false)}
        checkInDays={today.checkInDays}
        now={now}
      />
    </View>
  );
}

type BodyProps = {
  readonly today: Today;
  readonly now: number;
  readonly fresh: Today | undefined;
  readonly freshAt: number;
  /** When the phone read this Today from the server (the cached one's original read). */
  readonly readAt: number;
};

export function TodayScreen() {
  const query = useToday();
  const now = useNow();
  const { spacing } = useTokens();
  const today = query.data;
  const dayGone = today !== undefined && !readOnSameDay(now, query.dataUpdatedAt);
  const localDate = localDateOf(new Date(now));
  const { refetch } = query;
  useEffect(() => {
    // a new day on the phone's clock asks the server again (once a local day, not on each tick);
    // until it answers, Today is out of date
    if (dayGone) void refetch();
  }, [localDate, dayGone, refetch]);
  return (
    <Screen edges={TAB_SCREEN_EDGES}>
      <ScrollView style={styles.grow} contentContainerStyle={{ paddingBottom: spacing.space4 }}>
        <Header title={PLACE_COPY.today.label} root />
        {today === undefined ? (
          <DayStates query={query} loading={DAY_STATE_COPY.loadingToday} />
        ) : (
          <View style={{ gap: spacing.space3, paddingHorizontal: spacing.space4 }}>
            <Text variant="eyebrow" tone="muted">
              {dateLine(today.date, new Date(now))}
            </Text>
            {query.isRefetchError || dayGone ? (
              <OutOfDate
                dayGone={dayGone}
                updatedAt={query.dataUpdatedAt}
                now={now}
                onRetry={() => void query.refetch()}
              />
            ) : null}
            <TodayBody
              today={today}
              now={now}
              fresh={query.isFetchedAfterMount ? today : undefined}
              freshAt={query.dataUpdatedAt}
              readAt={query.dataUpdatedAt}
            />
          </View>
        )}
      </ScrollView>
      {today !== undefined && showsPintButton(today) ? <PintBar /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
});
