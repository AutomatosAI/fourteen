// The person's own week on the week screen (PRD-004 US-401): the strip, the days set out under it,
// and what can be done with them. A suggestion is the server's rule, so it says where it comes from
// and carries no AI caption. Who sees the days is the label's (src/sharing).

import type { ReactNode } from 'react';
import { View } from 'react-native';

import { sayDay } from '../charts/day-strip';
import { DayStrip } from '../charts/DayStrip';
import { useWhoSees } from '../sharing/use-who-sees';
import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Button, Card, ErrorState, LoadingState, Text, useAnnounce } from '../ui';
import { ChangeWeek } from './ChangeWeek';
import { DayRow } from './DayRow';
import type { PlannedDay } from './schemas';
import { WEEK_PLAN_COPY } from './strings';
import type { WeekScreenState } from './use-week-screen';
import { stripOf } from './view';
import { sessionWords, stripDays } from './words';

type Days = readonly PlannedDay[];

export type YourDaysProps = Readonly<{
  week: string;
  today: string;
  /** The dates the person has trained on, from Today's week. */
  trained: readonly string[];
  screen: WeekScreenState;
}>;

function DayList({ days, today }: { readonly days: Days; readonly today: string }) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space3 }}>
      {days.map((day) => (
        <DayRow key={day.date} date={day.date} says={sayDay(day.date, day.date === today, '')}>
          <Text level={3} weight={600}>
            {sessionWords(day.part, day.type)}
          </Text>
        </DayRow>
      ))}
    </View>
  );
}

function Actions({ children }: { readonly children: ReactNode }) {
  const { spacing } = useTokens();
  return <View style={{ gap: spacing.space2 }}>{children}</View>;
}

function Suggested({ days, today, screen }: SuggestedProps) {
  const none = days.length === 0;
  const hasKept = (screen.plan.data?.days.length ?? 0) > 0;
  const words = none ? WEEK_PLAN_COPY.nothingToSuggest : WEEK_PLAN_COPY.suggested;
  useAnnounce(words);
  return (
    <>
      <DayList days={days} today={today} />
      <Text level={4} tone="muted" accessibilityLiveRegion="polite">
        {words}
      </Text>
      <Actions>
        {none ? null : (
          <Button
            label={WEEK_PLAN_COPY.use}
            onPress={() => screen.save(days)}
            busy={screen.saving}
            fullWidth
          />
        )}
        <Button
          label={none ? WEEK_PLAN_COPY.addDay : WEEK_PLAN_COPY.change}
          variant="outline"
          onPress={() => screen.change(days)}
          disabled={screen.saving}
          fullWidth
        />
        {hasKept ? (
          <Button
            label={WEEK_PLAN_COPY.keepMine}
            variant="ghost"
            onPress={screen.leaveSuggestion}
            disabled={screen.saving}
            fullWidth
          />
        ) : null}
      </Actions>
    </>
  );
}

type SuggestedProps = Readonly<{ days: Days; today: string; screen: WeekScreenState }>;

function Kept({ days, today, screen }: SuggestedProps) {
  return (
    <>
      <DayList days={days} today={today} />
      <Actions>
        <Button
          label={WEEK_PLAN_COPY.change}
          variant="outline"
          onPress={() => screen.change(days)}
          disabled={!screen.canChange}
          fullWidth
        />
        <Button
          label={WEEK_PLAN_COPY.suggestAgain}
          variant="ghost"
          onPress={screen.suggest}
          disabled={!screen.canChange}
          fullWidth
        />
      </Actions>
    </>
  );
}

/** Under the strip, for what the screen is showing. */
function Under({ today, screen }: Pick<YourDaysProps, 'today' | 'screen'>) {
  const { view } = screen;
  switch (view.kind) {
    case 'suggesting':
      return <LoadingState label={WEEK_PLAN_COPY.suggesting} inline />;
    case 'notSuggested':
      return (
        <>
          <ErrorState error={screen.suggestionError} onRetry={screen.suggest} />
          <Button
            label={WEEK_PLAN_COPY.addDay}
            variant="outline"
            onPress={() => screen.change(screen.plan.data?.days ?? [])}
            disabled={!screen.canChange}
            fullWidth
          />
        </>
      );
    case 'suggested':
      return <Suggested days={view.days} today={today} screen={screen} />;
    case 'kept':
      return <Kept days={view.days} today={today} screen={screen} />;
    case 'none':
      return (
        <Button
          label={WEEK_PLAN_COPY.plan}
          onPress={screen.suggest}
          disabled={!screen.canChange}
          fullWidth
        />
      );
    default:
      return null;
  }
}

export function YourDays({ week, today, trained, screen }: YourDaysProps) {
  const { spacing } = useTokens();
  const seen = useWhoSees();
  const { view, plan } = screen;
  const days = stripOf(view, plan.data);
  // a suggestion, and a week being changed, are nobody else's until they are kept
  const isKept = view.kind === 'kept' || view.kind === 'none';
  return (
    <Card>
      <View style={{ gap: spacing.space4 }}>
        {view.kind === 'changing' ? (
          <ChangeWeek
            week={week}
            today={today}
            days={view.days}
            trained={trained}
            hasKept={(plan.data?.days.length ?? 0) > 0}
            saving={screen.saving}
            onChange={screen.setChanging}
            onSave={() => screen.save(view.days)}
            onCancel={screen.stopChanging}
          />
        ) : (
          <>
            <DayStrip
              days={stripDays({ week, today, days, trained })}
              accessibilityLabel={WEEK_PLAN_COPY.strip}
            />
            <Under today={today} screen={screen} />
          </>
        )}
        <WhoSees seen={seen(isKept ? 'weekPlan.days' : 'weekPlan.proposal')} />
      </View>
    </Card>
  );
}
