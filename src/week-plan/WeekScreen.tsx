// Your week ahead (PRD-004 US-401 to US-404; routes.week), on Today's stack: this week's or the
// next one's. The person's own days, suggested, changed and kept; on this week, a programme's next
// session, when they follow one; Chef's dinners for the week; its big nights; then the group's week,
// who is in and when. A server without the week ahead (no `consent.more`) has no such screen: it gives
// way to Today. What the phone holds stays on screen after a failed
// refresh, said so, and nothing is changed from it.

import { Redirect } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useNights } from '../big-nights/use-nights';
import { WeekNights } from '../big-nights/WeekNights';
import { MoreFirstSheet } from '../consent/MoreFirst';
import { DinnersCard } from '../dinners/DinnersCard';
import { weeksFrom } from '../dinners/week';
import { useMyGroups } from '../group/use-on-screen';
import { routes } from '../navigation/routes';
import { FlowScreen } from '../onboarding/FlowScreen';
import { NextSessionCard } from '../programmes/NextSessionCard';
import { useTokens } from '../styles/theme';
import { DayStates } from '../today/DayStates';
import { OutOfDateNote, SegmentedControl } from '../ui';
import { GroupWeek } from './GroupWeek';
import { WEEK_PLAN_COPY, WEEK_WORDING_COPY } from './strings';
import { useWeekDays } from './use-week-days';
import { useWeekOffered } from './use-week-plan';
import { useWeekScreen } from './use-week-screen';
import { weekOnScreen } from './week';
import { YourDays } from './YourDays';

type WeekBodyProps = Readonly<{
  week: string;
  today: string;
  trained: readonly string[];
  doingDry: boolean;
}>;

function WeekBody({ week, today, trained, doingDry }: WeekBodyProps) {
  const { spacing } = useTokens();
  const screen = useWeekScreen(week, today, useNights());
  const { plan, view } = screen;
  return (
    <View style={{ gap: spacing.space4 }}>
      {view.kind === 'loading' || view.kind === 'failed' ? (
        <DayStates query={plan} loading={WEEK_PLAN_COPY.loading} />
      ) : (
        <>
          {plan.isRefetchError ? <OutOfDateNote words={WEEK_PLAN_COPY.outOfDate} /> : null}
          <YourDays week={week} today={today} trained={trained} screen={screen} />
        </>
      )}
      {week === weeksFrom(today).current ? <NextSessionCard /> : null}
      <DinnersCard week={week} />
      <WeekNights week={week} today={today} doingDry={doingDry} />
      {plan.data === undefined ? null : (
        <GroupWeek
          week={week}
          today={today}
          plan={plan.data}
          more={screen.more}
          canChange={screen.canChange}
        />
      )}
      <MoreFirstSheet more={screen.more} words={WEEK_WORDING_COPY} />
    </View>
  );
}

/** `week`: the Monday a link named (paths.ts weekPath), or null for the one offered now. */
function PickWeek({ named }: { readonly named: string | null }) {
  const { spacing } = useTokens();
  const { today, now, trained, doingDry } = useWeekDays();
  const groupId = useMyGroups().onScreen?.id;
  const [picked, setPicked] = useState<string | null>(named);
  const weeks = weeksFrom(today);
  const week = weekOnScreen(picked, today, now);
  const options = [
    { value: weeks.current, label: WEEK_PLAN_COPY.thisWeek },
    { value: weeks.next, label: WEEK_PLAN_COPY.nextWeek },
  ];
  return (
    <View style={{ gap: spacing.space5 }}>
      <SegmentedControl
        options={options}
        value={week}
        onChange={setPicked}
        accessibilityLabel={WEEK_PLAN_COPY.whichWeek}
      />
      <WeekBody
        key={`${week} ${groupId}`}
        week={week}
        today={today}
        trained={trained}
        doingDry={doingDry}
      />
    </View>
  );
}

export function WeekScreen({ week }: { readonly week: string | null }) {
  const offered = useWeekOffered();
  if (!offered) return <Redirect href={routes.home} />;
  return (
    <FlowScreen title={WEEK_PLAN_COPY.title} backFallback={routes.home} width="reading">
      <PickWeek named={week} />
    </FlowScreen>
  );
}
