// Start a league (PRD-004 US-408), the owner's: its name, how long it runs (4, 6 or 8 weeks) and
// whether it counts from this week or the next Monday; this week until changed, so nothing waits.
// It says what the other groups see before anything is sent. A refusal keeps the sheet and what was
// typed, and says why.

import { useState } from 'react';
import { View } from 'react-native';

import { GROUP_NAME_MOST } from '../lib/typed-names';
import { useTokens } from '../styles/theme';
import { Button, SegmentedControl, Sheet, Text, TextField } from '../ui';
import { leagueRefusal } from './refusals';
import { LEAGUE_STARTS, LEAGUE_WEEKS, type LeagueStart } from './schemas';
import { Problem, SheetBody } from './SheetParts';
import { LEAGUE_OWNER_COPY } from './strings';
import { leagueNameWords } from './typed';
import { useStartLeague } from './use-league';

const WEEK_CHOICES = LEAGUE_WEEKS.map((weeks) => ({
  value: `${weeks}` as const,
  label: LEAGUE_OWNER_COPY.weeks(weeks),
}));
type WeekChoice = (typeof WEEK_CHOICES)[number]['value'];
const START_CHOICES = LEAGUE_STARTS.map((value) => ({
  value,
  label: LEAGUE_OWNER_COPY.startChoices[value],
}));

const weeksFor = (choice: WeekChoice) =>
  LEAGUE_WEEKS.find((weeks) => `${weeks}` === choice) ?? LEAGUE_WEEKS[0];

function Choice(props: { readonly label: string; readonly children: React.ReactNode }) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text level={4} weight={600}>
        {props.label}
      </Text>
      {props.children}
    </View>
  );
}

function Form({ onClose }: { readonly onClose: () => void }) {
  const start = useStartLeague();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | undefined>();
  const [weeks, setWeeks] = useState<WeekChoice>('4');
  const [starts, setStarts] = useState<LeagueStart>('this_week');
  const send = () => {
    const words = leagueNameWords(name);
    setProblem(words);
    if (words !== undefined || start.isPending) return;
    start.mutate({ name, weeks: weeksFor(weeks), starts }, { onSuccess: onClose });
  };
  return (
    <SheetBody title={LEAGUE_OWNER_COPY.startTitle}>
      <TextField
        label={LEAGUE_OWNER_COPY.name}
        placeholder={LEAGUE_OWNER_COPY.namePlaceholder}
        helper={LEAGUE_OWNER_COPY.nameHelper}
        error={problem}
        value={name}
        onChangeText={setName}
        maxLength={GROUP_NAME_MOST * 2}
        disabled={start.isPending}
        onSubmitEditing={send}
      />
      <Choice label={LEAGUE_OWNER_COPY.length}>
        <SegmentedControl
          options={WEEK_CHOICES}
          value={weeks}
          onChange={setWeeks}
          accessibilityLabel={LEAGUE_OWNER_COPY.length}
        />
      </Choice>
      <Choice label={LEAGUE_OWNER_COPY.starts}>
        <SegmentedControl
          options={START_CHOICES}
          value={starts}
          onChange={setStarts}
          accessibilityLabel={LEAGUE_OWNER_COPY.starts}
        />
      </Choice>
      <Text level={4} tone="muted">
        {LEAGUE_OWNER_COPY.startNote}
      </Text>
      <Problem words={start.isError ? leagueRefusal(start.error) : null} />
      <Button label={LEAGUE_OWNER_COPY.startGo} onPress={send} busy={start.isPending} fullWidth />
      <Button label={LEAGUE_OWNER_COPY.cancel} variant="ghost" onPress={onClose} fullWidth />
    </SheetBody>
  );
}

export function StartLeagueSheet(props: {
  readonly visible: boolean;
  readonly onClose: () => void;
}) {
  return (
    <Sheet visible={props.visible} onClose={props.onClose}>
      {props.visible ? <Form onClose={props.onClose} /> : null}
    </Sheet>
  );
}
