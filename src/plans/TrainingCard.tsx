// Today's training card (PRD-002 US-207): "Training today?" in the morning until the person has
// checked in, "Training tomorrow?" from noon (ask.ts). "I'm in" opens the choice: morning, midday
// or evening, and what if they like. The group's plans for that day show under it, with "Me too"
// beside a friend's. Changing your mind ("I'm not now") tells nobody. Every change reads Today
// again, so the card shows what the server holds. Works before and between seasons. Who is training
// now (PRD-004 US-413) is the card's first line; while it asks about tomorrow, one tap there is "I'm
// in" for today.

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '../api/errors';
import { useApiClient } from '../app-state/session';
import { useOneAtATime } from '../lib/one-at-a-time';
import type { MemberRef } from '../group/member-ref';
import { useWhoSees } from '../sharing/use-who-sees';
import { useTokens } from '../styles/theme';
import {
  CHECK_IN_TYPES,
  type CheckInType,
  type Plan,
  type PlanPart,
  type Today,
} from '../today/schemas';
import { CHECK_IN_COPY } from '../today/strings';
import { useRefreshDays } from '../today/use-today';
import { partNow } from '../training-now/now';
import { TrainingNowLine } from '../training-now/TrainingNowLine';
import { WhoSees } from '../today/WhoSees';
import { Button, Card, Pill, SegmentedControl, Text, useToast } from '../ui';
import { removePlan, setPlan, type NewPlan } from './api';
import { checkedInToday, offersMeToo, plansOf, type PlanDay } from './ask';
import { PART_WORDS, PLAN_COPY } from './strings';
import { planWords } from './words';

const PARTS = (['morning', 'midday', 'evening'] as const).map((value) => ({
  value,
  label: PART_WORDS[value],
}));

function usePlanChange(date: string) {
  const client = useApiClient();
  // a plan is the person's, kept in every group (PRD-003 US-301): every group's Today goes stale
  const refresh = useRefreshDays();
  const toast = useToast();
  const once = useOneAtATime();
  const change = useMutation({
    mutationFn: (plan: NewPlan | null) =>
      plan === null ? removePlan(client, date) : setPlan(client, date, plan),
    onSettled: refresh,
  });
  const run = (plan: NewPlan | null, after?: () => void) =>
    once((settled) =>
      change.mutate(plan, {
        onSuccess: () => {
          toast.show(plan === null ? PLAN_COPY.removed : PLAN_COPY.saved);
          after?.();
        },
        onError: (error) =>
          toast.show(
            isApiError(error) && error.code === 'day_closed'
              ? PLAN_COPY.dayClosed
              : PLAN_COPY.failed,
          ),
        onSettled: settled,
      }),
    );
  return { run, busy: change.isPending };
}

function Choose({ start, part: first, busy, onSave, onCancel }: ChooseProps) {
  const { spacing } = useTokens();
  const [part, setPart] = useState<PlanPart>(start?.part ?? first);
  const [type, setType] = useState<CheckInType | null>(start?.type ?? null);
  return (
    <View style={{ gap: spacing.space3 }}>
      <Text variant="eyebrow">{PLAN_COPY.when}</Text>
      <SegmentedControl
        options={PARTS}
        value={part}
        onChange={setPart}
        accessibilityLabel={PLAN_COPY.whenLabel}
      />
      <Text variant="eyebrow">{PLAN_COPY.what}</Text>
      <View style={[styles.wrap, { gap: spacing.space2 }]}>
        <Pill label={PLAN_COPY.anything} selected={type === null} onPress={() => setType(null)} />
        {CHECK_IN_TYPES.map((each) => (
          <Pill
            key={each}
            label={CHECK_IN_COPY.types[each]}
            selected={type === each}
            onPress={() => setType(each)}
          />
        ))}
      </View>
      <Button label={PLAN_COPY.save} onPress={() => onSave({ part, type })} busy={busy} fullWidth />
      <Button label={PLAN_COPY.cancel} variant="ghost" onPress={onCancel} fullWidth />
    </View>
  );
}

type ChooseProps = Readonly<{
  start: Plan | null;
  /** The part of the day picked to begin with, when there is no plan yet. */
  part: PlanPart;
  busy: boolean;
  onSave: (plan: NewPlan) => void;
  onCancel: () => void;
}>;

function Friends({ others, mine, today, date, onMeToo }: FriendsProps) {
  const { spacing } = useTokens();
  if (others.length === 0) {
    return (
      <Text level={5} tone="muted">
        {PLAN_COPY.nobody}
      </Text>
    );
  }
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text variant="eyebrow" tone="muted">
        {PLAN_COPY.whoIsIn}
      </Text>
      {others.map((plan) => (
        <View key={plan.member.memberId} style={[styles.row, { gap: spacing.space3 }]}>
          <Text level={4} style={styles.grow}>
            {`${plan.member.displayName}: ${planWords(date, plan.part, plan.type, today)}`}
          </Text>
          {offersMeToo(mine, plan) ? (
            <Button
              label={PLAN_COPY.meToo}
              accessibilityLabel={PLAN_COPY.meTooLabel(plan.member.displayName)}
              variant="outline"
              size="sm"
              onPress={() => onMeToo({ part: plan.part, type: plan.type })}
            />
          ) : null}
        </View>
      ))}
    </View>
  );
}

type FriendsProps = Readonly<{
  others: readonly Plan[];
  mine: Plan | null;
  today: string;
  date: string;
  onMeToo: (plan: NewPlan) => void;
}>;

/** Who is training now, with "I'm in" for today where the card asks about tomorrow. */
function NowOnCard({ today, day, training, now }: TrainingCardProps) {
  const { run, busy } = usePlanChange(today.date);
  if (day.day === 'today' || checkedInToday(today)) return <TrainingNowLine members={training} />;
  if (plansOf(today.plans, 'today').mine !== null) {
    return <TrainingNowLine members={training} join={{ kind: 'in' }} />;
  }
  const onJoin = () => run({ part: partNow(now), type: null });
  return <TrainingNowLine members={training} join={{ kind: 'offer', busy, onJoin }} />;
}

export type TrainingCardProps = Readonly<{
  today: Today;
  day: PlanDay;
  /** Who is training now; [] for nobody. */
  training: readonly MemberRef[];
  /** The phone's clock. */
  now: number;
}>;

export function TrainingCard(props: TrainingCardProps) {
  const { today, day, training, now } = props;
  const { spacing } = useTokens();
  const { run, busy } = usePlanChange(day.date);
  const [choosing, setChoosing] = useState(false);
  const seen = useWhoSees();
  const { mine, others } = plansOf(today.plans, day.day);
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <NowOnCard {...props} />
        <Text variant="title" level={4} accessibilityRole="header">
          {day.day === 'today' ? PLAN_COPY.today : PLAN_COPY.tomorrow}
        </Text>
        {choosing ? (
          <Choose
            start={mine}
            part={day.day === 'today' && training.length > 0 ? partNow(now) : 'evening'}
            busy={busy}
            onSave={(plan) => run(plan, () => setChoosing(false))}
            onCancel={() => setChoosing(false)}
          />
        ) : mine === null ? (
          <Button label={PLAN_COPY.imIn} onPress={() => setChoosing(true)} fullWidth />
        ) : (
          <View style={{ gap: spacing.space2 }}>
            <Text level={4} weight={600}>
              {PLAN_COPY.youreIn(planWords(day.date, mine.part, mine.type, today.date))}
            </Text>
            <WhoSees seen={seen('today.plans.you')} />
            <View style={[styles.row, { gap: spacing.space2 }]}>
              <Button
                label={PLAN_COPY.change}
                variant="outline"
                size="sm"
                onPress={() => setChoosing(true)}
              />
              <Button
                label={PLAN_COPY.out}
                variant="ghost"
                size="sm"
                onPress={() => run(null)}
                disabled={busy}
              />
            </View>
          </View>
        )}
        <Friends
          others={others}
          mine={mine}
          today={today.date}
          date={day.date}
          onMeToo={(plan) => run(plan)}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  grow: { flex: 1, minWidth: 0 },
});
