// Join a league (PRD-004 US-408), the owner's: the code another group's owner sent, typed in any
// case with or without spaces; there is no link. It says what the other groups will see. Each
// refusal has its own words, and typing again forgets the last one, so it only ever speaks for the
// code it was made for.

import { useState } from 'react';

import { INVITE_CODE_LENGTH, normaliseCode } from '../group/invite-code';
import { Button, Sheet, Text, TextField } from '../ui';
import { leagueRefusal } from './refusals';
import { Problem, SheetBody } from './SheetParts';
import { LEAGUE_OWNER_COPY } from './strings';
import { leagueCodeWords } from './typed';
import { useJoinLeague } from './use-league';

/** Room for the spaces and dashes a person may type around the six characters. */
const TYPED_MOST = INVITE_CODE_LENGTH * 2;

function Form({ onClose }: { readonly onClose: () => void }) {
  const join = useJoinLeague();
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string | undefined>();
  const send = () => {
    const words = leagueCodeWords(typed);
    setProblem(words);
    if (words !== undefined || join.isPending) return;
    join.mutate(normaliseCode(typed), { onSuccess: onClose });
  };
  const onType = (text: string) => {
    setTyped(text);
    setProblem(undefined);
    if (join.isError) join.reset();
  };
  return (
    <SheetBody title={LEAGUE_OWNER_COPY.joinTitle}>
      <Text level={4}>{LEAGUE_OWNER_COPY.joinLead}</Text>
      <TextField
        label={LEAGUE_OWNER_COPY.joinCode}
        value={typed}
        onChangeText={onType}
        onSubmitEditing={send}
        error={problem}
        maxLength={TYPED_MOST}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="join"
        disabled={join.isPending}
      />
      <Text level={4} tone="muted">
        {LEAGUE_OWNER_COPY.startNote}
      </Text>
      <Problem words={join.isError ? leagueRefusal(join.error) : null} />
      <Button label={LEAGUE_OWNER_COPY.joinGo} onPress={send} busy={join.isPending} fullWidth />
      <Button label={LEAGUE_OWNER_COPY.cancel} variant="ghost" onPress={onClose} fullWidth />
    </SheetBody>
  );
}

export function JoinLeagueSheet(props: {
  readonly visible: boolean;
  readonly onClose: () => void;
}) {
  return (
    <Sheet visible={props.visible} onClose={props.onClose}>
      {props.visible ? <Form onClose={props.onClose} /> : null}
    </Sheet>
  );
}
