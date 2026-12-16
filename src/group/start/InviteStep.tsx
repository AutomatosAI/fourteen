// Start a group, step 3 of 3 (C-05 / US-111's first box): the invite, shared as text through the
// phone's share sheet. The group exists by now, so there is no Back: Done reads the person again
// (the gate moves on) and opens the Group place. If starting the group opened no invite, one is
// made here (POST /v1/groups/current/invite).

import { useEffect, useState } from 'react';

import { refusalWords } from '../refusals';
import { FlowScreen } from '../../onboarding/FlowScreen';
import { Button, LoadingState, Text } from '../../ui';
import { InviteBlock } from '../InviteBlock';
import type { Group } from '../schemas';
import { INVITE_COPY, START_COPY } from '../strings';
import { useNewInvite } from '../use-group';

const NOTE_LEVEL = 3;

export type InviteStepProps = {
  readonly group: Group;
  readonly finishing: boolean;
  readonly onDone: () => void;
};

/** Makes an invite once when the group has none open; the call's state for the screen. */
function useInviteReady(group: Group) {
  // the group just started, named: the one on screen may not be it until the person is read again
  const make = useNewInvite(group.id);
  const [now] = useState(() => Date.now());
  const missing = group.invite === null || group.invite === undefined;
  const { mutate, isIdle } = make;
  useEffect(() => {
    if (missing && isIdle) mutate();
  }, [missing, isIdle, mutate]);
  return { invite: group.invite ?? make.data ?? null, make, now };
}

export function InviteStep({ group, finishing, onDone }: InviteStepProps) {
  const { invite, make, now } = useInviteReady(group);
  return (
    <FlowScreen
      title={START_COPY.inviteTitle}
      step={START_COPY.step(3)}
      back={false}
      footer={<Button label={START_COPY.done} onPress={onDone} busy={finishing} fullWidth />}
    >
      {invite !== null ? (
        <InviteBlock groupName={group.name} invite={invite} now={now} />
      ) : make.isError ? (
        <>
          <Text level={NOTE_LEVEL} tone="accent" accessibilityRole="alert">
            {refusalWords(make.error)}
          </Text>
          <Button label={INVITE_COPY.makeNew} onPress={() => make.mutate()} variant="outline" />
        </>
      ) : (
        <LoadingState label={INVITE_COPY.making} inline />
      )}
    </FlowScreen>
  );
}
