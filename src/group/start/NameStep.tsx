// Start a group, step 1 of 3 (C-05): the group's name, 1 to 40 characters, which friends see.
// Back from here goes to the Group place for a person already in a group (PRD-003 US-301).

import { useState } from 'react';

import { routes } from '../../navigation/routes';
import { FlowScreen } from '../../onboarding/FlowScreen';
import { Button, TextField } from '../../ui';
import { GROUP_NAME_MOST, groupNameProblem, type GroupNameProblem } from '../group-view';
import { START_COPY } from '../strings';
import { backFromAdding } from '../switcher';
import { useMyGroups } from '../use-on-screen';

const PROBLEM_WORDS: Readonly<Record<Exclude<GroupNameProblem, null>, string>> = Object.freeze({
  empty: START_COPY.nameNeeded,
  long: START_COPY.nameTooLong,
  characters: START_COPY.nameOneLine,
});

export type NameStepProps = {
  readonly name: string;
  readonly onName: (name: string) => void;
  readonly onNext: () => void;
};

export function NameStep({ name, onName, onNext }: NameStepProps) {
  const [error, setError] = useState<string | undefined>();
  // a person already in a group goes back to the Group place, not the first-run choice
  const back = backFromAdding(useMyGroups().groups, routes.startOrJoin, routes.group);
  const next = () => {
    const problem = groupNameProblem(name);
    setError(problem === null ? undefined : PROBLEM_WORDS[problem]);
    if (problem === null) onNext();
  };
  return (
    <FlowScreen
      title={START_COPY.nameTitle}
      step={START_COPY.step(1)}
      backFallback={back}
      footer={<Button label={START_COPY.next} onPress={next} fullWidth />}
    >
      <TextField
        label={START_COPY.nameLabel}
        placeholder={START_COPY.namePlaceholder}
        helper={START_COPY.nameHelper}
        error={error}
        value={name}
        onChangeText={onName}
        onSubmitEditing={next}
        maxLength={GROUP_NAME_MOST * 2}
        autoCapitalize="sentences"
        returnKeyType="next"
        autoFocus
      />
    </FlowScreen>
  );
}
