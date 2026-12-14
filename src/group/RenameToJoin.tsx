// A join refused with 409 name_taken (docs/api.md, Display names in a group): another member of
// that group already uses the person's name. The person picks another here (PUT /v1/me/name, by the
// name step's rule and words) and the same join is tried again with the code already found, so
// nothing is typed twice.

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { useApiClient } from '../app-state/session';
import { nameProblem, saveName } from '../onboarding/name';
import { nameRefusal, problemWords } from '../onboarding/name-words';
import { useTokens } from '../styles/theme';
import { Button, TextField } from '../ui';
import { JOIN_COPY } from './strings';

export type RenameToJoinProps = {
  /** Tries the same join again, once the new name is saved. */
  readonly onRenamed: () => void;
  readonly joining: boolean;
};

export function RenameToJoin({ onRenamed, joining }: RenameToJoinProps) {
  const client = useApiClient();
  const { spacing } = useTokens();
  const [name, setName] = useState('');
  const [shown, setShown] = useState<string | undefined>();
  const save = useMutation({
    mutationFn: (typed: string) => saveName(client, typed),
    onSuccess: onRenamed,
    onError: (error) => setShown(nameRefusal(error)),
  });
  const submit = () => {
    const problem = nameProblem(name);
    setShown(problemWords(problem));
    if (problem === null && !save.isPending) save.mutate(name);
  };
  return (
    <View style={{ gap: spacing.space3 }}>
      <TextField
        label={JOIN_COPY.newName}
        value={name}
        onChangeText={setName}
        onSubmitEditing={submit}
        error={shown}
        autoCapitalize="words"
        autoComplete="given-name"
        textContentType="givenName"
        returnKeyType="done"
        disabled={save.isPending || joining}
      />
      <Button
        label={JOIN_COPY.renameAndJoin}
        onPress={submit}
        busy={save.isPending || joining}
        fullWidth
      />
    </View>
  );
}
