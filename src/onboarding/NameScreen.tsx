// The name the group calls the person (PUT /v1/me/name; no frame asks it, so it is one step before
// start or join, drawn as the frames draw a step). The rule is name.ts; the server's own refusal
// (400 invalid_request) reads as the same words. On success the gate reads the person again and
// moves on.

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { useApiClient } from '../app-state/session';
import { useOneAtATime } from '../lib/one-at-a-time';
import { Button, TextField } from '../ui';
import { userMessage, isApiError } from '../api/errors';
import { FlowScreen } from './FlowScreen';
import { nameProblem, saveName, type NameProblem } from './name';
import { NAME_COPY } from './strings';
import { useRefreshPerson } from './use-me';

const PROBLEM_WORDS: Readonly<Record<Exclude<NameProblem, null>, string>> = Object.freeze({
  empty: NAME_COPY.empty,
  long: NAME_COPY.long,
  characters: NAME_COPY.characters,
  noLetter: NAME_COPY.noLetter,
});

function refusalOf(error: unknown): string {
  return isApiError(error) && error.code === 'invalid_request'
    ? NAME_COPY.characters
    : userMessage(error);
}

export function NameScreen() {
  const client = useApiClient();
  const refresh = useRefreshPerson();
  const [name, setName] = useState('');
  const once = useOneAtATime();
  const [shown, setShown] = useState<string | undefined>();
  const save = useMutation({
    mutationFn: (typed: string) => saveName(client, typed),
    onSuccess: () => refresh(),
    onError: (error) => setShown(refusalOf(error)),
  });
  const submit = () => {
    const problem = nameProblem(name);
    setShown(problem === null ? undefined : PROBLEM_WORDS[problem]);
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
