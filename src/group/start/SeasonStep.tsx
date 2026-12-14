// Start a group, step 2 of 3 (C-05): the season (the January preset), the two targets the server
// will propose for a group of one, shown and not changed here ("You can change them in Group
// settings"), and the forfeit line. Next starts the group (POST /v1/groups).

import { View } from 'react-native';

import { FlowScreen } from '../../onboarding/FlowScreen';
import { useTokens } from '../../styles/theme';
import { Button, Card, Chip, Text, TextField, useAnnounce } from '../../ui';
import { FORFEIT_MOST } from '../group-view';
import { JANUARY_2027, proposedTargets, seasonDays, seasonLabel } from '../season';
import { START_COPY } from '../strings';

const NUMBER_LEVEL = 3;
const LABEL_LEVEL = 3;
const NOTE_LEVEL = 3;

export type SeasonStepProps = {
  readonly forfeit: string;
  readonly onForfeit: (forfeit: string) => void;
  readonly forfeitError?: string;
  readonly note?: string;
  readonly busy: boolean;
  readonly onBack: () => void;
  readonly onNext: () => void;
};

function Targets() {
  const { spacing } = useTokens();
  const targets = proposedTargets(1, seasonDays(JANUARY_2027));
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
      lead={seasonLabel(JANUARY_2027)}
      step={START_COPY.step(2)}
      onBack={onBack}
      footer={
        <>
          <Note words={note} />
          <Button label={START_COPY.next} onPress={onNext} busy={busy} fullWidth />
        </>
      }
    >
      <Targets />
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
      />
    </FlowScreen>
  );
}
