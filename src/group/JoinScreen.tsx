// Join with a code (US-104; frame C-05 Join): the six characters typed in any case, or the code
// from an invite link kept through sign-up, consent and the name (pending-invite.ts) and offered
// here once. Find the group shows whose group it is (GET /v1/invites/{code}); Join puts the person
// in it (POST /v1/invites/{code}/join) and opens the Group place. A code that names nothing says
// so (C-Edge), and a full group, a person already in one and too many tries each have their words.

import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { useOneAtATime } from '../lib/one-at-a-time';
import { pendingInvite, takeInvite } from '../navigation/pending-invite';
import { routes } from '../navigation/routes';
import { FlowScreen } from '../onboarding/FlowScreen';
import { Button, TextField } from '../ui';
import { codeProblem, INVITE_CODE_LENGTH, normaliseCode } from './invite-code';
import { InvitePreviewBody, PreviewNote } from './InvitePreviewBody';
import { refusalWords } from './refusals';
import { JOIN_COPY } from './strings';
import { useInvitePreview, useJoinGroup } from './use-group';

/** Room for the spaces and dashes a person may type around the six characters. */
const TYPED_MOST = INVITE_CODE_LENGTH * 2;

/** The code a link brought, handed over once: kept in state, forgotten by the store. */
function useLinkCode(): string | null {
  const [fromLink] = useState(pendingInvite);
  useEffect(() => {
    takeInvite();
  }, []);
  return fromLink;
}

function useJoin() {
  const router = useRouter();
  const join = useJoinGroup();
  const once = useOneAtATime();
  // one join at a time: a second would come back already_in_group while the first worked
  const send = (code: string) =>
    once((done) =>
      join.mutate(code, { onSuccess: () => router.replace(routes.group), onSettled: done }),
    );
  return { join, send };
}

export function JoinScreen() {
  const fromLink = useLinkCode();
  const [typed, setTyped] = useState(fromLink ?? '');
  const [looked, setLooked] = useState<string | null>(fromLink);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const preview = useInvitePreview(looked);
  const { join, send } = useJoin();
  const find = () => {
    const problem = codeProblem(typed);
    setFieldError(
      problem === 'short'
        ? JOIN_COPY.codeShort
        : problem === 'characters'
          ? JOIN_COPY.codeCharacters
          : undefined,
    );
    const code = problem === null ? normaliseCode(typed) : null;
    if (code !== null && code === looked) void preview.refetch();
    setLooked(code);
  };
  const onType = (text: string) => {
    setTyped(text);
    if (looked !== null && normaliseCode(text) !== looked) setLooked(null);
  };
  const open = preview.data !== undefined && !preview.data.full && looked !== null;
  const footer = (
    <>
      <PreviewNote words={join.isError ? refusalWords(join.error) : undefined} />
      {open && preview.data ? (
        <Button
          label={JOIN_COPY.join(preview.data.groupName)}
          onPress={() => send(looked)}
          busy={join.isPending}
          fullWidth
        />
      ) : (
        <Button label={JOIN_COPY.find} onPress={find} busy={preview.isFetching} fullWidth />
      )}
    </>
  );
  return (
    <FlowScreen title={JOIN_COPY.title} backFallback={routes.startOrJoin} footer={footer}>
      <TextField
        label={JOIN_COPY.codeLabel}
        value={typed}
        onChangeText={onType}
        onSubmitEditing={find}
        error={fieldError}
        maxLength={TYPED_MOST}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="search"
        disabled={join.isPending}
      />
      {looked !== null ? (
        <InvitePreviewBody preview={preview} fromLink={looked === fromLink} />
      ) : null}
    </FlowScreen>
  );
}
