// The group's week of dinners (routes.groupDinners; PRD-009 US-904), on Group's stack: this week's
// or the next one's for the group on screen, or one night of it. A server without a group's dinners
// has no such screen: it gives way to Group. What the phone holds stays on screen after a failed
// refresh, said so.

import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import type { Night } from '../dinners/content';
import { dinnersPath } from '../dinners/paths';
import { DINNERS_COPY } from '../dinners/strings';
import { useMyGroups } from '../group/use-on-screen';
import { routes } from '../navigation/routes';
import { FlowScreen } from '../onboarding/FlowScreen';
import { useTokens } from '../styles/theme';
import { DayStates } from '../today/DayStates';
import { Button, EmptyState, OutOfDateNote, SegmentedControl, Text } from '../ui';
import { GroupNight } from './GroupNight';
import { ReportDinners } from './ReportDinners';
import { SharedWeek } from './SharedWeek';
import { GROUP_WEEK_COPY } from './strings';
import { useGroupDinnersOffered, useGroupWeeks } from './use-group-dinners';
import { useLiveWeek } from './use-live-week';
import { mayPlan } from './view';

type WeekProps = Readonly<{
  week: string;
  today: string;
  /** This week or next: the person may still plan dinners for it. */
  plannable: boolean;
}>;

function Week({ week, today, plannable }: WeekProps) {
  const { spacing } = useTokens();
  const router = useRouter();
  const query = useLiveWeek(week);
  const dinners = query.data;
  if (dinners === undefined) return <DayStates query={query} loading={GROUP_WEEK_COPY.loading} />;
  return (
    <View style={{ gap: spacing.space4 }}>
      {query.isRefetchError ? <OutOfDateNote words={GROUP_WEEK_COPY.outOfDate} /> : null}
      {dinners.kind === 'shared' ? (
        <SharedWeek
          dinners={dinners}
          today={today}
          freshAt={query.dataUpdatedAt}
          stale={query.isRefetchError}
        />
      ) : dinners.kind === 'held' ? (
        <>
          <Text level={4}>{GROUP_WEEK_COPY.held}</Text>
          <ReportDinners dinnersId={dinners.id} />
        </>
      ) : (
        <View style={{ gap: spacing.space3 }}>
          <EmptyState
            title={GROUP_WEEK_COPY.none}
            message={plannable ? GROUP_WEEK_COPY.noneLine : undefined}
          />
          {plannable ? (
            <Button
              label={GROUP_WEEK_COPY.plan}
              variant="outline"
              onPress={() => router.push(dinnersPath(week))}
              fullWidth
            />
          ) : null}
        </View>
      )}
    </View>
  );
}

function PickWeek({ named }: { readonly named: string | null }) {
  const { spacing } = useTokens();
  const { current, next, today } = useGroupWeeks();
  const group = useMyGroups().onScreen;
  const [picked, setPicked] = useState<string | null>(named);
  const week = picked ?? current;
  const plannable = mayPlan(week, { current, next });
  const options = [
    { value: current, label: DINNERS_COPY.thisWeek },
    { value: next, label: DINNERS_COPY.nextWeek },
  ];
  return (
    <View style={{ gap: spacing.space5 }}>
      {group === null ? null : (
        <Text level={3} tone="muted">
          {group.name}
        </Text>
      )}
      {plannable ? (
        <SegmentedControl
          options={options}
          value={week}
          onChange={setPicked}
          accessibilityLabel={GROUP_WEEK_COPY.whichWeek}
        />
      ) : null}
      <Week key={`${group?.id} ${week}`} week={week} today={today} plannable={plannable} />
    </View>
  );
}

/** `week` and `night`: what a link named (paths.ts), or null. */
export function GroupDinnersScreen({
  week,
  night,
}: Readonly<{ week: string | null; night: Night | null }>) {
  const offered = useGroupDinnersOffered();
  if (!offered) return <Redirect href={routes.group} />;
  if (week !== null && night !== null) return <GroupNight week={week} night={night} />;
  return (
    <FlowScreen title={GROUP_WEEK_COPY.title} backFallback={routes.group} width="reading">
      <PickWeek named={week} />
    </FlowScreen>
  );
}
