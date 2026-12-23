// Start a group, step 2 of 3 (C-05; PRD-002 US-201): when the season starts (Today or Next
// Monday) and how long it runs (2 weeks, 4 weeks, the month for a start on
// the 1st, 8 weeks), opening on "Today, 4 weeks", with the dates it makes; the two targets the
// server will propose for a group of one, shown and not changed here ("You can change them in Group
// settings"); and the forfeit line. Next starts the group (POST /v1/groups).

import { View } from 'react-native';

import { FlowScreen } from '../../onboarding/FlowScreen';
import { useTokens } from '../../styles/theme';
import { Button, Card, Chip, Text, TextField, useAnnounce } from '../../ui';
import { FORFEIT_MOST } from '../group-view';
import { proposedTargets, seasonDays, seasonLabel, type SeasonDates } from '../season';
import type { SeasonPick, StartChoice } from '../season-choices';
import { SeasonPicker } from '../SeasonPicker';
import { START_COPY } from '../strings';

const NUMBER_LEVEL = 3;
const LABEL_LEVEL = 3;
const NOTE_LEVEL = 3;

export type SeasonStepProps = {
  /** The phone's date: the group starts in the phone's time zone. */
  readonly today: string;
  readonly starts: readonly StartChoice[];
  readonly pick: SeasonPick;
  readonly onPick: (pick: SeasonPick) => void;
  /** The dates the pick makes. */
  readonly dates: SeasonDates;
  readonly forfeit: string;
  readonly onForfeit: (forfeit: string) => void;
  readonly forfeitError?: string;
  readonly note?: string;
  readonly busy: boolean;
  readonly onBack: () => void;
  readonly onNext: () => void;
};

function Targets({ dates }: { readonly dates: SeasonDates }) {
  const { spacing } = useTokens();
  const targets = proposedTargets(1, seasonDays(dates));
  const rows = [
    { label: START_COPY.sessions, value: targets.sessions },
    { label: START_COPY.dryDays, value: targets.dryDays },
  ];
  return (
    <Card header={{ label: START_COPY.targetsTitle }}>
      <View style={{ gap: spacing.space3 }}>
        <Chip label={START_COPY.groupSees} />
        {rows.map((row) => (
          <View key={row.label} accessible accessibilityLabel={`${row.label}: ${row.value}`}>
            <Text level={LABEL_LEVEL} tone="muted">
              {row.label}
            </Text>
            <Text variant="title" level={NUMBER_LEVEL}>
              {String(row.value)}
            </Text>
          </View>
        ))}
        <Text level={NOTE_LEVEL} tone="muted">
          {START_COPY.targetsNote}
        </Text>
      </View>
    </Card>
  );
}

function Note({ words }: { readonly words?: string }) {
  useAnnounce(words);
  if (!words) return null;
  return (
    <Text level={NOTE_LEVEL} tone="accent" accessibilityRole="alert">
      {words}
    </Text>
  );
}

export function SeasonStep(props: SeasonStepProps) {
  const { forfeit, onForfeit, forfeitError, note, busy, onBack, onNext } = props;
  return (
    <FlowScreen
      title={START_COPY.seasonTitle}
      lead={seasonLabel(props.dates)}
      step={START_COPY.step(2)}
      onBack={onBack}
      footer={
        <>
          <Note words={note} />
          <Button label={START_COPY.next} onPress={onNext} busy={busy} fullWidth />
        </>
      }
    >
      <SeasonPicker
        starts={props.starts}
        today={props.today}
        pick={props.pick}
        onPick={props.onPick}
        disabled={busy}
      />
      <Targets dates={props.dates} />
      <TextField
        label={START_COPY.forfeitLabel}
        placeholder={START_COPY.forfeitPlaceholder}
        helper={START_COPY.forfeitHelper}
        error={forfeitError}
        value={forfeit}
        onChangeText={onForfeit}
        maxLength={FORFEIT_MOST * 2}
        disabled={busy}
        returnKeyType="done"
        onSubmitEditing={onNext}
      />
    </FlowScreen>
  );
}
