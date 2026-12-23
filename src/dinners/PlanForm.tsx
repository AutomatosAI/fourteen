// Plan my dinners, the ask (PRD-004 US-404): how many nights, how many it serves, the most minutes a
// night, what is in already, what to avoid, and Use leftovers (on). When fewer nights are left this
// week than asked for, it says how many Chef will plan: the server picks them. Under the form, why
// the last ask gave no draft (OutcomeNote.tsx).

import { View } from 'react-native';

import { RECIPE_MINUTES } from '../book/ask';
import { Choice, Serves } from '../book/AskForm';
import { ASK_COPY } from '../book/strings';
import { useTokens } from '../styles/theme';
import { SwitchRow, Text, TextField } from '../ui';
import { NIGHT_COUNTS, type DinnerChoices } from './ask';
import { PLAN_COPY } from './strings';

export type PlanFormProps = Readonly<{
  choices: DinnerChoices;
  onChange: (choices: DinnerChoices) => void;
  /** The nights of the week still to come. */
  left: number;
  /** Return on a line does what the screen's main key does. */
  onSubmit: () => void;
}>;

export function PlanForm({ choices, onChange, left, onSubmit }: PlanFormProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space5 }}>
      <View style={{ gap: spacing.space2 }}>
        <Choice
          title={PLAN_COPY.nights}
          options={NIGHT_COUNTS}
          value={choices.nights}
          words={String}
          onChange={(nights) => onChange({ ...choices, nights })}
        />
        {left < choices.nights ? (
          <Text level={5} tone="muted">
            {PLAN_COPY.nightsLeft(left)}
          </Text>
        ) : null}
      </View>
      <Serves value={choices.serves} onChange={(serves) => onChange({ ...choices, serves })} />
      <Choice
        title={PLAN_COPY.minutes}
        options={RECIPE_MINUTES}
        value={choices.minutes}
        words={ASK_COPY.minutes}
        onChange={(minutes) => onChange({ ...choices, minutes })}
      />
      <TextField
        label={PLAN_COPY.have}
        value={choices.have}
        onChangeText={(have) => onChange({ ...choices, have })}
        helper={PLAN_COPY.haveHelper}
        onSubmitEditing={onSubmit}
      />
      <TextField
        label={PLAN_COPY.avoid}
        value={choices.avoid}
        onChangeText={(avoid) => onChange({ ...choices, avoid })}
        helper={PLAN_COPY.avoidHelper}
        onSubmitEditing={onSubmit}
      />
      <SwitchRow
        title={PLAN_COPY.leftovers}
        detail={PLAN_COPY.leftoversDetail}
        value={choices.leftovers}
        onChange={(leftovers) => onChange({ ...choices, leftovers })}
      />
    </View>
  );
}
