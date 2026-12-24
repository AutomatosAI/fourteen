// Plan my dinners (PRD-004 US-404; routes.dinners), on Coaches's stack: this week's or the next
// one's. With none kept, the ask; then Chef writing, which goes on when the screen is left; then the
// draft, read whole and kept, asked again or put away; then the dinners by day and the shopping list.
// The dinners are the person's alone. A server without them (no `consent.more`) has no such screen:
// it gives way to Recipes. Every word of Chef's is screened as it is read (schemas.ts).

import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { routes } from '../navigation/routes';
import { FlowScreen } from '../onboarding/FlowScreen';
import { useTokens } from '../styles/theme';
import { Button, ErrorState, LoadingState, OutOfDateNote, SegmentedControl, Text } from '../ui';
import { DraftView } from './DraftView';
import { KeptView } from './KeptView';
import { OutcomeNote, Writing } from './OutcomeNote';
import { PlanForm } from './PlanForm';
import { DINNERS_COPY, PLAN_COPY } from './strings';
import { useDinners, useDinnersOffer } from './use-dinners';
import { useDinnersToday, usePlanner, useUndecidedWeeks } from './use-planner';
import { useWeek, type Week } from './use-week';
import { openingWeek } from './view';
import { nightsLeft, tonightIn, weeksFrom, type Weeks } from './week';
import { WordingSheet } from './WordingSheet';

const weekWords = (weeks: Weeks, week: string) =>
  week === weeks.next ? PLAN_COPY.weekWords.next : PLAN_COPY.weekWords.current;

function Form({ plan, weeks, left }: Readonly<{ plan: Week; weeks: Weeks; left: number }>) {
  const { spacing } = useTokens();
  const behind = plan.draft !== null ? PLAN_COPY.backToDraft : PLAN_COPY.backToKept;
  return (
    <View style={{ gap: spacing.space5 }}>
      <Text level={3} tone="muted">
        {DINNERS_COPY.lead}
      </Text>
      {plan.heldBack ? <Text level={4}>{DINNERS_COPY.heldBack}</Text> : null}
      {plan.kept === null ? null : (
        <Text level={4} tone="muted">
          {PLAN_COPY.replaces}
        </Text>
      )}
      <PlanForm
        choices={plan.choices}
        onChange={plan.setChoices}
        left={left}
        onSubmit={() => {
          if (plan.elsewhere === null) void plan.send();
        }}
      />
      {plan.elsewhere === null ? null : <Writing week={weekWords(weeks, plan.elsewhere)} />}
      <OutcomeNote outcome={plan.outcome} onAgain={plan.send} />
      <View style={{ gap: spacing.space2 }}>
        <Button
          label={PLAN_COPY.send}
          onPress={plan.send}
          disabled={plan.elsewhere !== null}
          fullWidth
        />
        {plan.draft === null && plan.kept === null ? null : (
          <Button label={behind} variant="ghost" onPress={plan.leaveForm} fullWidth />
        )}
      </View>
      <Text level={5} tone="muted">
        {DINNERS_COPY.onlyYou}
      </Text>
    </View>
  );
}

function WeekBody({ week, weeks, today }: WeekBodyProps) {
  const { spacing } = useTokens();
  const plan = useWeek(week);
  const { view, dinners, wording } = plan;
  const tonight = tonightIn(week, today);
  return (
    <View style={{ gap: spacing.space4 }}>
      {view.kind === 'writing' ? <Writing week={weekWords(weeks, week)} /> : null}
      {view.kind === 'loading' ? <LoadingState label={DINNERS_COPY.loading} inline /> : null}
      {view.kind === 'failed' ? (
        <ErrorState error={dinners.error} onRetry={() => void dinners.refetch()} />
      ) : null}
      {view.kind === 'form' ? (
        <Form plan={plan} weeks={weeks} left={nightsLeft(week, today)} />
      ) : null}
      {view.kind === 'draft' || view.kind === 'kept' ? (
        <OutcomeNote outcome={plan.outcome} onAgain={plan.send} />
      ) : null}
      {view.kind === 'draft' ? (
        <DraftView
          draft={view.draft}
          tonight={tonight}
          replaces={plan.kept !== null}
          keeping={plan.keeping}
          onKeep={() => plan.keep(view.draft)}
          onAskAgain={() => plan.askAgain(view.draft)}
          onPutAway={plan.putAway}
        />
      ) : null}
      {view.kind === 'kept' ? (
        <>
          {dinners.isRefetchError ? <OutOfDateNote words={DINNERS_COPY.outOfDate} /> : null}
          <KeptView
            week={week}
            dinners={view.dinners.content}
            tonight={tonight}
            onPlanAgain={plan.planAgain}
          />
        </>
      ) : null}
      <WordingSheet
        visible={wording.visible}
        agreed={wording.agreed}
        onAgreed={() => wording.carryOn(plan.sendNow)}
        onClose={wording.close}
      />
    </View>
  );
}

type WeekBodyProps = Readonly<{ week: string; weeks: Weeks; today: string }>;

/** The week on screen: the one named or picked, else the one to open on, which then stays. */
function useWeekOnScreen(named: string | null, weeks: Weeks, left: number) {
  const { data: kept, isError } = useDinners(weeks.current);
  const planner = usePlanner().state;
  const drafted = useUndecidedWeeks();
  const [picked, setPicked] = useState<string | null>(named);
  const chosen = picked === weeks.current || picked === weeks.next ? picked : null;
  const opening = openingWeek({ ...weeks, left, kept, planner, drafted });
  const week = chosen ?? opening ?? weeks.current;
  const settled = chosen === null && (opening !== null || isError);
  useEffect(() => {
    if (settled) setPicked(week);
  }, [settled, week]);
  return { week, setPicked };
}

function PickWeek({ named }: { readonly named: string | null }) {
  const { spacing } = useTokens();
  const today = useDinnersToday();
  const weeks = weeksFrom(today);
  const { week, setPicked } = useWeekOnScreen(named, weeks, nightsLeft(weeks.current, today));
  const options = [
    { value: weeks.current, label: DINNERS_COPY.thisWeek },
    { value: weeks.next, label: DINNERS_COPY.nextWeek },
  ];
  return (
    <View style={{ gap: spacing.space5 }}>
      <SegmentedControl
        options={options}
        value={week}
        onChange={setPicked}
        accessibilityLabel={DINNERS_COPY.whichWeek}
      />
      <WeekBody key={week} week={week} weeks={weeks} today={today} />
    </View>
  );
}

/** `week`: the Monday a link named (paths.ts dinnersPath), or null for the one to open on. */
export function DinnersScreen({ week }: { readonly week: string | null }) {
  const { offered } = useDinnersOffer();
  if (!offered) return <Redirect href={routes.recipes} />;
  return (
    <FlowScreen title={DINNERS_COPY.title} backFallback={routes.recipes} width="reading">
      <PickWeek named={week} />
    </FlowScreen>
  );
}
