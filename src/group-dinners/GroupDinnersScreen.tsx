// The group's week of dinners (routes.groupDinners; PRD-009 US-904), on Group's stack: this week's
// or the next one's for the group on screen, or one night of it. A server without a group's dinners
// has no such screen: it gives way to Group. What the phone holds stays on screen after a failed
// refresh, said so. On a wide window the Group place draws the same picker beside the chat
// (src/chat/GroupAside.tsx), with `KeptWeek`: the chat holds the group's one live stream there.

import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState, type ComponentType } from 'react';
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
import { useGroupDinners, useGroupDinnersOffered, useGroupWeeks } from './use-group-dinners';
import { useLiveWeek } from './use-live-week';
import { mayPlan, readEvery } from './view';

type WeekProps = Readonly<{
  week: string;
  today: string;
  /** This week or next: the person may still plan dinners for it. */
  plannable: boolean;
}>;

type WeekViewProps = WeekProps & Readonly<{ query: ReturnType<typeof useGroupDinners> }>;

function WeekView({ week, today, plannable, query }: WeekViewProps) {
  const { spacing } = useTokens();
  const router = useRouter();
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

function LiveWeek(props: WeekProps) {
  return <WeekView {...props} query={useLiveWeek(props.week)} />;
}

/** Beside the chat, which holds the stream: read once a minute, and each time the place is opened. */
export function KeptWeek(props: WeekProps) {
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const query = useGroupDinners(props.week, readEvery(focused, true));
  const { refetch } = query;
  useEffect(() => {
    if (focused) void refetch();
  }, [focused, refetch]);
  return <WeekView {...props} query={query} />;
}

type PickWeekProps = Readonly<{
  named: string | null;
  Week: ComponentType<WeekProps>;
  /** Over the picker where the screen has no title of its own for it. */
  heading?: string;
}>;

export function PickWeek({ named, Week, heading }: PickWeekProps) {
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
      {heading === undefined && group !== null ? (
        <Text level={3} tone="muted">
          {group.name}
        </Text>
      ) : null}
      {heading === undefined ? null : (
        <Text variant="title" level={4} accessibilityRole="header">
          {heading}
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
      <PickWeek named={week} Week={LiveWeek} />
    </FlowScreen>
  );
}
