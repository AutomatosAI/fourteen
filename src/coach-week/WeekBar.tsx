// A private thread's "Sees your week" (US-305): shown while the switch is on, in the threads of the
// coaches who get the week (takesWeek: Auto, Trainer, Physio and Sleep, never Chef). Tapping it
// opens the same list and the switch (WeekSheet.tsx). When the server refuses a turn for want of the
// health wording (403 health_consent_required, use-coach-week.ts weekRefused), the switch is off
// already and this opens the consent step. Nothing is drawn on Android, where no week is sent
// (week.ts weekOffered).

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHealthPort } from '../health/use-health';
import { useTokens } from '../styles/theme';
import { Pill } from '../ui';
import { COACH_WEEK_COPY } from './strings';
import { useCoachWeekOn, useConsentAsked } from './use-coach-week';
import { takesWeek, weekOffered } from './week';
import { WeekSheet } from './WeekSheet';

type Open = 'closed' | 'list' | 'consent';

export function WeekBar({ coach }: { readonly coach: string }) {
  const { spacing } = useTokens();
  const port = useHealthPort();
  const on = useCoachWeekOn();
  const asked = useConsentAsked();
  const seen = useRef(asked);
  const [open, setOpen] = useState<Open>('closed');
  useEffect(() => {
    if (asked === seen.current) return;
    seen.current = asked;
    if (takesWeek(coach)) setOpen('consent');
  }, [asked, coach]);
  if (!weekOffered(port.source) || !takesWeek(coach)) return null;
  return (
    <>
      {on ? (
        <View style={[styles.bar, { paddingHorizontal: spacing.space4 }]}>
          <Pill label={COACH_WEEK_COPY.bar} selected={false} onPress={() => setOpen('list')} />
        </View>
      ) : null}
      <WeekSheet
        visible={open !== 'closed'}
        asking={open === 'consent'}
        onClose={() => setOpen('closed')}
      />
    </>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row' },
});
