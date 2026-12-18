// Today on a big night (PRD-004 US-403; on-the-day.ts). On the day: the pint button first, then the
// PRD's fixed words and the way to ask Chef for a drink without alcohol, which opens Chef's own
// thread. From the next morning: one private question, as after a pint press, instead of the pint's
// own when both are waiting (either answer deals with both), so the person is asked once. None of
// the words are a model's, so none carries the AI caption.

import { useRouter } from 'expo-router';
import Beer from 'lucide-react-native/icons/beer';
import { useState } from 'react';
import { View } from 'react-native';

import { threadPath } from '../coaches/coaches';
import { useMyGroups } from '../group/use-on-screen';
import { PintSheet } from '../pint/PintSheet';
import { PINT_COPY } from '../pint/strings';
import { useAcknowledgeFollowUp } from '../pint/use-pint';
import { FollowUpCard } from '../pint/FollowUpCard';
import { useTokens } from '../styles/theme';
import { readOnSameDay } from '../today/dry-card';
import { showsFollowUp } from '../today/pint-shown';
import type { Today } from '../today/schemas';
import { WhoSees } from '../today/WhoSees';
import { Button, Card, Text } from '../ui';
import type { BigNight } from './nights';
import { onTheDay } from './on-the-day';
import { BIG_NIGHT_COPY } from './strings';
import { useForgetNight, useNights, useNightsFollowToday, useToldSettled } from './use-nights';
import { toldWords } from './words';

function Tonight({ night, settled }: { readonly night: BigNight; readonly settled: boolean }) {
  const { spacing } = useTokens();
  const router = useRouter();
  const { groups } = useMyGroups();
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <Button label={PINT_COPY.button} icon={Beer} onPress={() => setOpen(true)} fullWidth />
        <Text variant="title" level={4} accessibilityRole="header">
          {BIG_NIGHT_COPY.tonightTitle}
        </Text>
        <Text level={4}>{BIG_NIGHT_COPY.tonightBody}</Text>
        <Button
          label={BIG_NIGHT_COPY.askChef}
          variant="outline"
          onPress={() => router.navigate(threadPath('chef'))}
          fullWidth
        />
        <Text level={5} tone="muted">
          {toldWords(night, groups, settled)}
        </Text>
      </View>
      <PintSheet visible={open} onClose={() => setOpen(false)} />
    </Card>
  );
}

/** The morning after, asked privately: the answer goes to nobody. */
function Asking({ night, pintWaits }: { readonly night: BigNight; readonly pintWaits: boolean }) {
  const { spacing } = useTokens();
  const router = useRouter();
  const forget = useForgetNight();
  const acknowledge = useAcknowledgeFollowUp();
  const answered = () => {
    if (pintWaits) acknowledge.mutate();
    forget(night.date);
  };
  const tellAuto = () => {
    answered();
    router.navigate(threadPath('auto'));
  };
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {BIG_NIGHT_COPY.afterTitle}
        </Text>
        <WhoSees seen="you" />
        <Text level={4}>{BIG_NIGHT_COPY.afterBody}</Text>
        <Button label={BIG_NIGHT_COPY.tellAuto} onPress={tellAuto} fullWidth />
        <Button label={BIG_NIGHT_COPY.done} variant="ghost" onPress={answered} fullWidth />
      </View>
    </Card>
  );
}

export type BigNightCardsProps = Readonly<{
  today: Today;
  now: number;
  /** When the phone read this Today from the server. */
  readAt: number;
}>;

/** The night that is on, and the one question of the morning: last night's, or the pint's. */
export function BigNightCards({ today, now, readAt }: BigNightCardsProps) {
  const nights = useNights();
  useNightsFollowToday(today, readAt);
  // Today's own answer says whether tonight's was told; last night's needs the told ones read
  const settled = useToldSettled();
  const { tonight, asking } = onTheDay({
    nights,
    today,
    nowMs: now,
    sameDay: readOnSameDay(now, readAt),
  });
  return (
    <>
      {tonight === null ? null : (
        <Tonight night={tonight} settled={settled || tonight.date === today.date} />
      )}
      {asking === null ? (
        <FollowUpCard waiting={showsFollowUp(today)} />
      ) : (
        <Asking night={asking} pintWaits={showsFollowUp(today)} />
      )}
    </>
  );
}
