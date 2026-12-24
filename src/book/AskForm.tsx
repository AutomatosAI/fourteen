// The two ask forms (PRD-002 US-204, US-205): Trainer's (how long, the kit, the focus and a line
// the person may add) and Chef's (how long, how many it serves, what is in the fridge and what to
// avoid). Choices are pills, one picked; the lines are optional. A line the server would refuse
// says why on the screen (ask.ts), as does the safety gate's card.

import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { IconButton, Pill, Text, TextField } from '../ui';
import {
  FOCUSES,
  KITS,
  RECIPE_MINUTES,
  SERVES_FEWEST,
  SERVES_MOST,
  WORKOUT_MINUTES,
  type RecipeChoices,
  type WorkoutChoices,
} from './ask';
import { ASK_COPY } from './strings';

/** One question with its answers as pills, one picked (the dinners' and the programme's forms ask with it too). */
export function Choice<T extends string | number>(props: ChoiceProps<T>) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text variant="eyebrow" accessibilityRole="header">
        {props.title}
      </Text>
      <View style={[styles.wrap, { gap: spacing.space2 }]}>
        {props.options.map((option) => (
          <Pill
            key={String(option)}
            label={props.words(option)}
            selected={option === props.value}
            onPress={() => props.onChange(option)}
          />
        ))}
      </View>
    </View>
  );
}

type ChoiceProps<T> = Readonly<{
  title: string;
  options: readonly T[];
  value: T;
  words: (option: T) => string;
  onChange: (option: T) => void;
}>;

export type WorkoutFormProps = Readonly<{
  choices: WorkoutChoices;
  onChange: (choices: WorkoutChoices) => void;
  /** Return on the line does what the screen's main key does. */
  onSubmit: () => void;
}>;

export function WorkoutForm({ choices, onChange, onSubmit }: WorkoutFormProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space5 }}>
      <Choice
        title={ASK_COPY.howLong}
        options={WORKOUT_MINUTES}
        value={choices.minutes}
        words={ASK_COPY.minutes}
        onChange={(minutes) => onChange({ ...choices, minutes })}
      />
      <Choice
        title={ASK_COPY.kit}
        options={KITS}
        value={choices.kit}
        words={(kit) => ASK_COPY.kits[kit]}
        onChange={(kit) => onChange({ ...choices, kit })}
      />
      <Choice
        title={ASK_COPY.focus}
        options={FOCUSES}
        value={choices.focus}
        words={(focus) => ASK_COPY.focuses[focus]}
        onChange={(focus) => onChange({ ...choices, focus })}
      />
      <TextField
        label={ASK_COPY.note}
        value={choices.note}
        onChangeText={(note) => onChange({ ...choices, note })}
        helper={ASK_COPY.noteHelper}
        onSubmitEditing={onSubmit}
      />
    </View>
  );
}

/** How many it serves, one at a time. */
export function Serves({
  value,
  onChange,
}: Readonly<{ value: number; onChange: (serves: number) => void }>) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text variant="eyebrow" accessibilityRole="header">
        {ASK_COPY.serves}
      </Text>
      <View style={[styles.row, { gap: spacing.space4 }]}>
        <IconButton
          icon={Minus}
          accessibilityLabel={ASK_COPY.fewer}
          onPress={() => onChange(value - 1)}
          disabled={value <= SERVES_FEWEST}
          variant="outline"
        />
        <Text variant="title" level={3} accessibilityLabel={ASK_COPY.servesValue(value)}>
          {String(value)}
        </Text>
        <IconButton
          icon={Plus}
          accessibilityLabel={ASK_COPY.more}
          onPress={() => onChange(value + 1)}
          disabled={value >= SERVES_MOST}
          variant="outline"
        />
      </View>
    </View>
  );
}

export type RecipeFormProps = Readonly<{
  choices: RecipeChoices;
  onChange: (choices: RecipeChoices) => void;
  onSubmit: () => void;
}>;

export function RecipeForm({ choices, onChange, onSubmit }: RecipeFormProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space5 }}>
      <Choice
        title={ASK_COPY.howLong}
        options={RECIPE_MINUTES}
        value={choices.minutes}
        words={ASK_COPY.minutes}
        onChange={(minutes) => onChange({ ...choices, minutes })}
      />
      <Serves value={choices.serves} onChange={(serves) => onChange({ ...choices, serves })} />
      <TextField
        label={ASK_COPY.have}
        value={choices.have}
        onChangeText={(have) => onChange({ ...choices, have })}
        helper={ASK_COPY.haveHelper}
        onSubmitEditing={onSubmit}
      />
      <TextField
        label={ASK_COPY.avoid}
        value={choices.avoid}
        onChangeText={(avoid) => onChange({ ...choices, avoid })}
        helper={ASK_COPY.avoidHelper}
        onSubmitEditing={onSubmit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center' },
});
