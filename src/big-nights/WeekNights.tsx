// The week's big nights on the week screen (PRD-004 US-403): each one marked in that week from today
// on, with who knows, and the way to take it back; and the way to mark one, for a person doing dry
// days (the pint button's own rule). A night marked before dry days went off can still be taken
// back. Nights told on another phone, or before a sign-out, come with
// the server's answer as this opens; until it has come, one kept here is not said to be yours alone.

import { useState } from 'react';
import { View } from 'react-native';

import { sayDay } from '../charts/day-strip';
import { useMyGroups } from '../group/use-on-screen';
import { weekdayName, weekOf } from '../lib/calendar';
import { useOneAtATime } from '../lib/one-at-a-time';
import { useTokens } from '../styles/theme';
import { Button, Card, Sheet, Text, useToast } from '../ui';
import { DayRow } from '../week-plan/DayRow';
import { BigNightForm } from './BigNightForm';
import type { BigNight } from './nights';
import { nightRefusalWords } from './refusals';
import { BIG_NIGHT_COPY, KIND_WORDS } from './strings';
import { useFollowTold, useNightChanges, useNights } from './use-nights';
import { startNight, toldWords } from './words';

type NightRowProps = Readonly<{ night: BigNight; today: string; settled: boolean }>;

function NightRow({ night, today, settled }: NightRowProps) {
  const toast = useToast();
  const once = useOneAtATime();
  const { groups } = useMyGroups();
  const { takeBack } = useNightChanges(today);
  const kind = KIND_WORDS[night.kind];
  const remove = () =>
    once((settled) => {
      takeBack(night.date)
        .then(() => toast.show(BIG_NIGHT_COPY.removed))
        .catch((error: unknown) => toast.show(nightRefusalWords(error)))
        .finally(settled);
    });
  return (
    <DayRow date={night.date} says={sayDay(night.date, night.date === today, '')}>
      <Text level={3} weight={600}>
        {kind}
      </Text>
      <Text level={5} tone="muted">
        {toldWords(night, groups, settled)}
      </Text>
      <Button
        label={BIG_NIGHT_COPY.remove}
        accessibilityLabel={BIG_NIGHT_COPY.removeLabel(kind, weekdayName(night.date))}
        variant="ghost"
        size="sm"
        onPress={remove}
      />
    </DayRow>
  );
}

export type WeekNightsProps = Readonly<{
  week: string;
  today: string;
  /** The person does dry days: only then can a night be marked. */
  doingDry: boolean;
}>;

export function WeekNights({ week, today, doingDry }: WeekNightsProps) {
  const { spacing } = useTokens();
  const [open, setOpen] = useState(false);
  const settled = useFollowTold(today);
  const days = weekOf(week);
  const nights = useNights().filter((night) => night.date >= today && days.includes(night.date));
  if (!doingDry && nights.length === 0) return null;
  const close = () => setOpen(false);
  return (
    <Card>
      <View style={{ gap: spacing.space4 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {BIG_NIGHT_COPY.title}
        </Text>
        {nights.map((night) => (
          <NightRow key={night.date} night={night} today={today} settled={settled} />
        ))}
        {doingDry ? (
          <>
            {nights.length === 0 ? (
              <Text level={4} tone="muted">
                {BIG_NIGHT_COPY.lead}
              </Text>
            ) : null}
            <Button
              label={BIG_NIGHT_COPY.mark}
              variant="outline"
              onPress={() => setOpen(true)}
              fullWidth
            />
          </>
        ) : null}
      </View>
      <Sheet visible={open} onClose={close}>
        {open ? (
          <BigNightForm today={today} start={startNight(week, today)} onClose={close} />
        ) : null}
      </Sheet>
    </Card>
  );
}
