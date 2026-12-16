// Join with a code (US-104; frame C-05 Join): the six characters typed in any case, or the code
// from an invite link kept through sign-up, consent and the name (pending-invite.ts) and offered
// here once. Find the group shows whose group it is (GET /v1/invites/{code}); Join puts the person
// in it (POST /v1/invites/{code}/join) and opens the Group place. A code that names nothing says
// so (C-Edge), and a full group, a person already in one and too many tries each have their words.
// A name another member already uses (409 name_taken) asks for another name, then tries the same
// join again (RenameToJoin.tsx). Editing the code or pressing Find forgets the last refusal, and a
// refusal only ever speaks for the code it was made for (join-footer.ts). A person already in a
// group joins another the same way (PRD-003 US-301) and lands in it; a code for a group they are in
// (409 already_in_group) offers to open that group, and a sixth group (409 too_many_groups) says
// why not.

import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { useOneAtATime } from '../lib/one-at-a-time';
import { pendingInvite, takeInvite } from '../navigation/pending-invite';
import { routes } from '../navigation/routes';
import { FlowScreen } from '../onboarding/FlowScreen';
import { Button, TextField } from '../ui';
import { codeProblem, INVITE_CODE_LENGTH, normaliseCode } from './invite-code';
import { InvitePreviewBody, PreviewNote } from './InvitePreviewBody';
import { joinFooter } from './join-footer';
import { refusalCode, refusalWords } from './refusals';
import { RenameToJoin } from './RenameToJoin';
import { GROUPS_COPY, JOIN_COPY } from './strings';
import { backFromAdding, groupToOpen } from './switcher';
import { useInvitePreview, useJoinGroup } from './use-group';
import { useMyGroups, usePickGroup } from './use-on-screen';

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
  // one join at a time: a second would come back already_in_group (that group) while the first worked
  const send = (code: string) =>
    once((done) =>
      join.mutate(code, { onSuccess: () => router.replace(routes.group), onSettled: done }),
    );
  return { join, send };
}

type JoinFooterProps = {
  readonly looked: string | null;
  readonly preview: ReturnType<typeof useInvitePreview>;
  readonly join: ReturnType<typeof useJoinGroup>;
  readonly onJoin: (code: string) => void;
  readonly onFind: () => void;
};

/** The refusal's words, then Join (or a new name, after name_taken), or Find the group. */
function JoinFooter({ looked, preview, join, onJoin, onFind }: JoinFooterProps) {
  const group = preview.data !== undefined && !preview.data.full ? preview.data : null;
  const refused = join.isError ? { code: join.variables, error: join.error } : null;
  const footer = joinFooter({ looked, found: group !== null, refused });
  const button = (() => {
    if (footer.kind === 'find' || group === null || looked === null) {
      return <Button label={JOIN_COPY.find} onPress={onFind} busy={preview.isFetching} fullWidth />;
    }
    if (footer.kind === 'rename') {
      return <RenameToJoin onRenamed={() => onJoin(looked)} joining={join.isPending} />;
    }
    return (
      <Button
        label={JOIN_COPY.join(group.groupName)}
        onPress={() => onJoin(looked)}
        busy={join.isPending}
        fullWidth
      />
    );
  })();
  return (
    <>
      <PreviewNote words={footer.error === undefined ? undefined : refusalWords(footer.error)} />
      {refusalCode(footer.error) === 'already_in_group' ? (
        <OpenGroup groupName={preview.data?.groupName} />
      ) : (
        button
      )}
    </>
  );
}

/** After 409 already_in_group: open that group, when the person's groups name it once. */
function OpenGroup({ groupName }: { readonly groupName: string | undefined }) {
  const router = useRouter();
  const { groups } = useMyGroups();
  const pick = usePickGroup();
  const group = groupToOpen(groups, groupName);
  if (group === null) return null;
  return (
    <Button
      label={GROUPS_COPY.open(group.name)}
      onPress={() => {
        pick(group.id);
        router.replace(routes.group);
      }}
      fullWidth
    />
  );
}

export function JoinScreen() {
  const fromLink = useLinkCode();
  const [typed, setTyped] = useState(fromLink ?? '');
  const [looked, setLooked] = useState<string | null>(fromLink);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const preview = useInvitePreview(looked);
  const { join, send } = useJoin();
  const { groups } = useMyGroups();
  const find = () => {
    join.reset();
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
    join.reset();
    if (looked !== null && normaliseCode(text) !== looked) setLooked(null);
  };
  const footer = (
    <JoinFooter looked={looked} preview={preview} join={join} onJoin={send} onFind={find} />
  );
  return (
    <FlowScreen
      title={JOIN_COPY.title}
      backFallback={backFromAdding(groups, routes.startOrJoin, routes.group)}
      footer={footer}
    >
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
