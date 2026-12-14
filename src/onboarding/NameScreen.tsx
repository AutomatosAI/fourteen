// The name the group calls the person (PUT /v1/me/name; no frame asks it, so it is one step before
// start or join, drawn as the frames draw a step). The rule is name.ts; the server's refusals read
// as name-words.ts says (400 invalid_request as the same words, 409 name_taken as its own). On
// success the gate reads the person again and moves on.

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { useApiClient } from '../app-state/session';
import { useOneAtATime } from '../lib/one-at-a-time';
import { Button, TextField } from '../ui';
import { FlowScreen } from './FlowScreen';
import { nameProblem, saveName } from './name';
import { nameRefusal, problemWords } from './name-words';
import { NAME_COPY } from './strings';
import { useRefreshPerson } from './use-me';

export function NameScreen() {
  const client = useApiClient();
  const refresh = useRefreshPerson();
  const [name, setName] = useState('');
  const once = useOneAtATime();
  const [shown, setShown] = useState<string | undefined>();
  const save = useMutation({
    mutationFn: (typed: string) => saveName(client, typed),
    onSuccess: () => refresh(),
    onError: (error) => setShown(nameRefusal(error)),
  });
  const submit = () => {
    const problem = nameProblem(name);
    setShown(problemWords(problem));
    if (problem === null) once((done) => save.mutate(name, { onSettled: done }));
  };
  return (
    <FlowScreen
      title={NAME_COPY.title}
      lead={NAME_COPY.lead}
      back={false}
      footer={<Button label={NAME_COPY.next} onPress={submit} busy={save.isPending} fullWidth />}
    >
      <TextField
        label={NAME_COPY.label}
        value={name}
        onChangeText={setName}
        onSubmitEditing={submit}
        error={shown}
        autoCapitalize="words"
        autoComplete="given-name"
        textContentType="givenName"
        returnKeyType="done"
        disabled={save.isPending}
      />
    </FlowScreen>
  );
}
