// The programme's ask (PRD-004 US-411): how many weeks, how many sessions a week (the person's
// target to begin with), then a workout's own choices and line (src/book/AskForm.tsx).

import { View } from 'react-native';

import { Choice, WorkoutForm } from '../book/AskForm';
import { useTokens } from '../styles/theme';
import { SESSIONS_A_WEEK, sessionsPicked, WEEKS, type ProgrammeChoices } from './ask';
import { PROGRAMME_COPY } from './strings';

export type ProgrammeFormProps = Readonly<{
  choices: ProgrammeChoices;
  /** The person's sessions a week; null before they have set one. */
  target: number | null;
  onChange: (choices: ProgrammeChoices) => void;
  /** Return on the line does what the screen's main key does. */
  onSubmit: () => void;
}>;

export function ProgrammeForm({ choices, target, onChange, onSubmit }: ProgrammeFormProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space5 }}>
      <Choice
        title={PROGRAMME_COPY.howManyWeeks}
        options={WEEKS}
        value={choices.weeks}
        words={PROGRAMME_COPY.weeks}
        onChange={(weeks) => onChange({ ...choices, weeks })}
      />
      <Choice
        title={PROGRAMME_COPY.howOften}
        options={SESSIONS_A_WEEK}
        value={sessionsPicked(choices, target)}
        words={PROGRAMME_COPY.sessions}
        onChange={(sessionsAWeek) => onChange({ ...choices, sessionsAWeek })}
      />
      <WorkoutForm
        choices={choices}
        onChange={(workout) => onChange({ ...choices, ...workout })}
        onSubmit={onSubmit}
      />
    </View>
  );
}
