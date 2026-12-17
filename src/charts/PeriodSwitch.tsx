// Today / This week / This month over a chart (periods.ts), as one segmented control. At the
// largest text sizes the three words are wider than a card: the control then scrolls sideways, so
// each can still be reached.

import { ScrollView } from 'react-native';

import { SegmentedControl } from '../ui';
import { PERIOD_OPTIONS, type Period } from './periods';

export type PeriodSwitchProps = Readonly<{
  value: Period;
  onChange: (period: Period) => void;
  /** What it switches: "Your training: today, this week or this month". */
  accessibilityLabel: string;
}>;

export function PeriodSwitch({ value, onChange, accessibilityLabel }: PeriodSwitchProps) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <SegmentedControl<Period>
        options={PERIOD_OPTIONS}
        value={value}
        onChange={onChange}
        accessibilityLabel={accessibilityLabel}
      />
    </ScrollView>
  );
}
