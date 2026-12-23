// Today (C-08, C-Android-08): from GET /v1/today only. The dry card, your week and the group, in
// that order; the season's start or end around them. Every number on it is the server's (R6).
// After a failed refresh it keeps what the phone holds under "Last updated …" with Try again, and
// an answer given meanwhile waits on the phone (use-dry-answer.ts). Below the group: the asks for
// the evening reminder and for Health, and a workout found in Health (TodayAsks.tsx). The pint
// button sits at the foot, outside the scroll, so it is in reach without scrolling (src/pint), and
// the next morning's follow-up comes first when it is waiting; both only for a person doing dry
// days (pint-shown.ts). On a big night (src/big-nights) its card comes before them, with the pint
// button at its head, and the morning after asks one question. A workout under way comes first of all ("Carry on"); after the week, the
// challenge, who's training and, outside a season, something to do (EveryDayCards.tsx). With two
// or more groups the switcher sits under the title (src/group/GroupSwitcher.tsx, nothing with one),
// and Today is the group on screen's, drawn afresh for each group. From the round-up on a week's last
// day, the picture of the week to share comes over the week card (src/wrapped). Under the
// week, the week ahead's card (src/week-plan) and the group's dinner tonight (src/group-dinners); a
// room to train in (src/together) comes right after "Carry on". On a wide window (the iPad standard,
// T4) the dry question and the week are the first column and the group the second, under one title;
// narrower, it is the phone's one scroll in the phone's order (src/layout).

import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { BigNightCards } from '../big-nights/BigNightCards';
import { TonightCard } from '../group-dinners/TonightCard';
import { GroupSwitcher } from '../group/GroupSwitcher';
import { useMyGroups } from '../group/use-on-screen';
import { localDateOf } from '../lib/local-day';
import { StepsLine } from '../health-more/StepsLine';
import { TwoColumns } from '../layout/TwoColumns';
import { useWidthClass } from '../layout/use-layout';
import { PintBar } from '../pint/PintBar';
import { PLACE_COPY } from '../places/strings';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { TogetherCard } from '../together/TogetherCard';
import { Button, Header, OutOfDateNote, Screen, Text, useToast } from '../ui';
import { CarryOnCard } from '../workouts/CarryOnCard';
import { CheckInSheet } from './CheckInSheet';
import { DayStates } from './DayStates';
import { dryCardOf, readOnSameDay } from './dry-card';
import { DryCard } from './DryCard';
import { EveryDayCards } from './EveryDayCards';
import { GroupTodayCard } from './GroupTodayCard';
import { showsPintButton } from './pint-shown';
import { TodayAsks } from './TodayAsks';
import type { Today } from './schemas';
import { SeasonNote } from './SeasonNote';
import { DAY_STATE_COPY, OUT_OF_DATE_COPY, WEEK_COPY } from './strings';
import { useDryAnswer } from './use-dry-answer';
import { useNow, useTakeBack, useToday } from './use-today';
import { WeekCard } from './WeekCard';
import { WeekAheadCard } from '../week-plan/WeekAheadCard';
import { useWidgetNote } from '../widgets/use-widget-note';
import { WrappedCard } from '../wrapped/WrappedOffer';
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
    <View style={{ gap: spacing.space3, paddingHorizontal: spacing.space4 }}>
      <CarryOnCard />
      <TogetherCard today={today} now={now} readAt={readAt} />
      <BigNightCards today={today} now={now} readAt={readAt} />
      <SeasonNote today={today} />
      <DryCard card={card} today={today} answering={answering} onChange={setChanging} />
      <WrappedCard today={today} now={now} readAt={readAt} />
      {today.week === null ? null : (
        <WeekCard
          today={today}
          week={today.week}
          onCheckIn={() => setCheckingIn(true)}
          onTakeBack={onTakeBack}
          takingBack={takeBack.isPending}
        />
      )}
      <WeekAheadCard today={today} now={now} readAt={readAt} />
      <TonightCard today={today} now={now} readAt={readAt} />
      <CheckInSheet
        visible={checkingIn}
        onClose={() => setCheckingIn(false)}
        checkInDays={today.checkInDays}
        now={now}
      />
    </View>
  );
}

/** The group's side: the challenge, who's training, the group, then the steps and the asks. */
function TodayGroup({ today, now, fresh, freshAt, readAt }: BodyProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space3, paddingHorizontal: spacing.space4 }}>
      <EveryDayCards today={today} now={now} readAt={readAt} />
      <GroupTodayCard today={today} />
      <StepsLine />
      <TodayAsks today={today} now={now} fresh={fresh} freshAt={freshAt} />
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

type HeadProps = {
  readonly query: ReturnType<typeof useToday>;
  readonly now: number;
  readonly dayGone: boolean;
};

/** Above both columns: the title, the group on screen, and where the read stands. */
function TodayHead({ query, now, dayGone }: HeadProps) {
  const { spacing } = useTokens();
  const today = query.data;
  const title = PLACE_COPY.today.label;
  return (
    <>
      <Header
        title={title}
        root
        trailing={today === undefined ? undefined : dateLine(today.date, new Date(now))}
      />
      <GroupSwitcher />
      {today === undefined ? (
        <DayStates query={query} loading={DAY_STATE_COPY.loadingToday} />
      ) : null}
      {today !== undefined && (query.isRefetchError || dayGone) ? (
        <View style={{ paddingHorizontal: spacing.space4, paddingBottom: spacing.space3 }}>
          <OutOfDate
            dayGone={dayGone}
            updatedAt={query.dataUpdatedAt}
            now={now}
            onRetry={() => void query.refetch()}
          />
        </View>
      ) : null}
    </>
  );
}

/** What both columns draw from; null until there is a Today to draw. */
function shownOf({ data, dataUpdatedAt, isFetchedAfterMount }: HeadProps['query'], now: number) {
  if (data === undefined) return null;
  const fresh = isFetchedAfterMount ? data : undefined;
  return { today: data, now, fresh, freshAt: dataUpdatedAt, readAt: dataUpdatedAt };
}

export function TodayScreen() {
  const query = useToday();
  const now = useNow();
  const { spacing } = useTokens();
  const wide = useWidthClass() === 'wide';
  const today = query.data;
  const dayGone = today !== undefined && !readOnSameDay(now, query.dataUpdatedAt);
  const localDate = localDateOf(new Date(now));
  const { refetch } = query;
  const groupId = useMyGroups().onScreen?.id;
  useWidgetNote(today, query.dataUpdatedAt);
  useEffect(() => {
    // a new day on the phone's clock asks the server again (once a local day, not on each tick);
    // until it answers, Today is out of date
    if (dayGone) void refetch();
  }, [localDate, dayGone, refetch]);
  const shown = shownOf(query, now);
  return (
    <Screen edges={TAB_SCREEN_EDGES} width={wide ? 'full' : 'reading'}>
      <TwoColumns
        head={<TodayHead query={query} now={now} dayGone={dayGone} />}
        first={shown === null ? null : <TodayBody key={groupId} {...shown} />}
        second={shown === null ? null : <TodayGroup key={groupId} {...shown} />}
        gap={spacing.space3}
        contentStyle={{ paddingBottom: spacing.space4 }}
      />
      {today !== undefined && showsPintButton(today) ? <PintBar /> : null}
    </Screen>
  );
}
