// Today (C-08, C-Android-08): from GET /v1/today only. The dry card, your week and the group, in
// that order; the season's start or end around them. Every number on it is the server's (R6).
// After a failed refresh it keeps what the phone holds under "Last updated …" with Try again, and
// an answer given meanwhile waits on the phone (use-dry-answer.ts). Below the group: the asks for
// the evening reminder and for Health, and a workout found in Health (TodayAsks.tsx). The pint bar
// is slice C's: not drawn.

import { useRouter } from 'expo-router';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import { useState } from 'react';
import { View } from 'react-native';

import { longDate, monthName, isWholeMonth } from '../lib/calendar';
import { routes } from '../navigation/routes';
import { PLACE_COPY } from '../places/strings';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { Button, Card, Header, OutOfDateNote, Screen, Text, useToast } from '../ui';
import { CheckInSheet } from './CheckInSheet';
import { DayStates } from './DayStates';
import { dryCardOf } from './dry-card';
import { DryCard } from './DryCard';
import { GroupTodayCard } from './GroupTodayCard';
import { TodayAsks } from './TodayAsks';
import type { Today } from './schemas';
import { DAY_STATE_COPY, OUT_OF_DATE_COPY, SEASON_TODAY_COPY, WEEK_COPY } from './strings';
import { useDryAnswer } from './use-dry-answer';
import { useNow, useTakeBack, useToday } from './use-today';
import { WeekCard } from './WeekCard';
import { dateLine, lastUpdatedLine } from './words';

function OutOfDate({ updatedAt, now, onRetry }: OutOfDateProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <OutOfDateNote words={OUT_OF_DATE_COPY.holds} />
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

function TodayBody({ today, now, fresh, freshAt }: BodyProps) {
  const { spacing } = useTokens();
  const toast = useToast();
  const answering = useDryAnswer(fresh, freshAt);
  const takeBack = useTakeBack();
  const [changing, setChanging] = useState<string | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const hour = new Date(now).getHours();
  const card = dryCardOf({ today, hour, waiting: answering.waiting, changing });
  const onTakeBack = () =>
    takeBack.mutate(today.date, {
      onSuccess: () => toast.show(WEEK_COPY.takenBack),
      onError: () => toast.show(WEEK_COPY.takeBackFailed),
    });
  return (
    <View style={{ gap: spacing.space3 }}>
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
      <GroupTodayCard today={today} />
      <TodayAsks today={today} now={now} fresh={fresh} freshAt={freshAt} />
      <CheckInSheet
        visible={checkingIn}
        onClose={() => setCheckingIn(false)}
        yesterdayOpen={today.dry.yesterday?.open ?? false}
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
};

export function TodayScreen() {
  const query = useToday();
  const now = useNow();
  const { spacing } = useTokens();
  const today = query.data;
  return (
    <Screen edges={TAB_SCREEN_EDGES} scroll>
      <Header title={PLACE_COPY.today.label} root />
      {today === undefined ? (
        <DayStates query={query} loading={DAY_STATE_COPY.loadingToday} />
      ) : (
        <View style={{ gap: spacing.space3, paddingHorizontal: spacing.space4 }}>
          <Text variant="eyebrow" tone="muted">
            {dateLine(today.date, new Date(now))}
          </Text>
          {query.isRefetchError ? (
            <OutOfDate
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
          />
        </View>
      )}
    </Screen>
  );
}
