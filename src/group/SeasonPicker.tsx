// When a season starts and how long it runs (PRD-002 US-201), with the existing segmented control:
// no date picker, no new dependency. The dates the pick makes are shown under it, so the person
// sees exactly what they are choosing. Used by Start a group (step 2) and the dates sheet in Group
// settings. The choices and the dates are season-choices.ts's (pure).

import { View } from 'react-native';

import { shortDate } from '../lib/calendar';
import { useTokens } from '../styles/theme';
import { SegmentedControl, Text, type SegmentOption } from '../ui';
import { useAnnounce } from '../ui/use-announce';
import { seasonDays, seasonLabel } from './season';
import {
  lengthChoices,
  pickWithin,
  pickedDates,
  type Length,
  type SeasonPick,
  type StartChoice,
  type StartKind,
} from './season-choices';
import { SEASON_PICK_COPY } from './strings';

const LABEL_LEVEL = 4;
const DATES_LEVEL = 3;

export type SeasonPickerProps = {
  readonly starts: readonly StartChoice[];
  /** The group's date: a start on it reads "Today", the Monday after it "Next Monday". */
  readonly today: string;
  readonly pick: SeasonPick;
  readonly onPick: (pick: SeasonPick) => void;
  readonly disabled?: boolean;
};

/** A start's words: its own name from today; its date when the first free day is later. */
export function startLabel(choice: StartChoice, today: string, first: string): string {
  if (choice.kind === 'newYear') return SEASON_PICK_COPY.starts.newYear;
  return first === today ? SEASON_PICK_COPY.starts[choice.kind] : shortDate(choice.date);
}

export function SeasonPicker({ starts, today, pick, onPick, disabled }: SeasonPickerProps) {
  const { spacing } = useTokens();
  const made = pickWithin(pick, starts);
  const first = starts[0]?.date ?? today;
  const startDate = starts.find((choice) => choice.kind === made.start)?.date ?? first;
  const startOptions: SegmentOption<StartKind>[] = starts.map((choice) => ({
    value: choice.kind,
    label: startLabel(choice, today, first),
  }));
  const lengthOptions: SegmentOption<Length>[] = lengthChoices(startDate).map((length) => ({
    value: length,
    label: SEASON_PICK_COPY.lengths[length],
  }));
  const dates = pickedDates(made, starts);
  const datesWords =
    dates === null ? null : SEASON_PICK_COPY.dates(seasonLabel(dates), seasonDays(dates));
  // On screen from the start: VoiceOver reads the first dates in order; a new pick's are said.
  useAnnounce(datesWords, datesWords !== null, { changesOnly: true });
  return (
    <View style={{ gap: spacing.space3 }}>
      <Text level={LABEL_LEVEL} tone="muted">
        {SEASON_PICK_COPY.startLabel}
      </Text>
      <SegmentedControl
        options={startOptions}
        value={made.start}
        onChange={(start) => onPick(pickWithin({ ...made, start }, starts))}
        accessibilityLabel={SEASON_PICK_COPY.startLabel}
        disabled={disabled}
      />
      <Text level={LABEL_LEVEL} tone="muted">
        {SEASON_PICK_COPY.lengthLabel}
      </Text>
      <SegmentedControl
        options={lengthOptions}
        value={made.length}
        onChange={(length) => onPick({ ...made, length })}
        accessibilityLabel={SEASON_PICK_COPY.lengthLabel}
        disabled={disabled}
      />
      {datesWords === null ? null : (
        <Text variant="title" level={DATES_LEVEL} accessibilityLiveRegion="polite">
          {datesWords}
        </Text>
      )}
    </View>
  );
}
