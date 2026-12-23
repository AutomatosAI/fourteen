// Beside the group chat on a wide window (the iPad standard, T4): who is in this week or next, and
// the group's dinners, which below wide are a tap away from the place. It opens no stream of its
// own: the chat holds the group's one, so these are read once a minute and each time the place is
// opened. A server with neither leaves the chat all the room.

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { MoreFirstSheet, useMoreFirst } from '../consent/MoreFirst';
import { weeksFrom } from '../dinners/week';
import { KeptWeek, PickWeek } from '../group-dinners/GroupDinnersScreen';
import { GROUP_WEEK_COPY } from '../group-dinners/strings';
import { useGroupDinnersOffered } from '../group-dinners/use-group-dinners';
import { useTokens } from '../styles/theme';
import { DayStates } from '../today/DayStates';
import { OutOfDateNote, SegmentedControl } from '../ui';
import { GroupWeek } from '../week-plan/GroupWeek';
import { WEEK_PLAN_COPY, WEEK_WORDING_COPY } from '../week-plan/strings';
import { useWeekDays } from '../week-plan/use-week-days';
import { useWeekOffered, useWeekPlan } from '../week-plan/use-week-plan';
import { weekOnScreen } from '../week-plan/week';

/** Whether there is anything to put beside the chat. */
export function useGroupAsideOffered(): boolean {
  const week = useWeekOffered();
  const dinners = useGroupDinnersOffered();
  return week || dinners;
}

function WhoIsIn() {
  const { spacing } = useTokens();
  const { today, now } = useWeekDays();
  const [picked, setPicked] = useState<string | null>(null);
  const weeks = weeksFrom(today);
  const week = weekOnScreen(picked, today, now);
  const plan = useWeekPlan(week);
  const more = useMoreFirst();
  const { refetch } = plan;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  const options = [
    { value: weeks.current, label: WEEK_PLAN_COPY.thisWeek },
    { value: weeks.next, label: WEEK_PLAN_COPY.nextWeek },
  ];
  return (
    <View style={{ gap: spacing.space3 }}>
      <SegmentedControl
        options={options}
        value={week}
        onChange={setPicked}
        accessibilityLabel={WEEK_PLAN_COPY.whichWeek}
      />
      {plan.data === undefined ? (
        <DayStates query={plan} loading={WEEK_PLAN_COPY.loading} />
      ) : (
        <>
          {plan.isRefetchError ? <OutOfDateNote words={WEEK_PLAN_COPY.outOfDate} /> : null}
          <GroupWeek
            week={week}
            today={today}
            plan={plan.data}
            more={more}
            canChange={plan.isFetchedAfterMount && !plan.isRefetchError}
          />
        </>
      )}
      <MoreFirstSheet more={more} words={WEEK_WORDING_COPY} />
    </View>
  );
}

export function GroupAside() {
  const { spacing } = useTokens();
  const week = useWeekOffered();
  const dinners = useGroupDinnersOffered();
  return (
    <ScrollView
      contentContainerStyle={{ gap: spacing.space6, padding: spacing.space4 }}
      keyboardShouldPersistTaps="handled"
    >
      {week ? <WhoIsIn /> : null}
      {dinners ? <PickWeek named={null} Week={KeptWeek} heading={GROUP_WEEK_COPY.title} /> : null}
    </ScrollView>
  );
}
