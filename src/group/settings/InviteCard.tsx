// Group settings' invite (C-GS), for every member: the open invite with Share the invite, or the
// line that says none is open. The owner also has Make a new invite (the old code stops working)
// and Cancel the invite; each change says what it did.

import { useState } from 'react';
import { View } from 'react-native';

import { useTokens } from '../../styles/theme';
import { Button, Card, Text, useToast } from '../../ui';
import { InviteBlock } from '../InviteBlock';
import { refusalWords } from '../refusals';
import type { Group } from '../schemas';
import { GROUP_SETTINGS_COPY, INVITE_COPY, INVITE_NOTES } from '../strings';
import { useCancelInvite, useNewInvite } from '../use-group';

const LINE_LEVEL = 2;

function useInviteActions() {
  const toast = useToast();
  const make = useNewInvite();
  const cancel = useCancelInvite();
  const failed = (error: unknown) => toast.show(refusalWords(error));
  return {
    busy: make.isPending || cancel.isPending,
    makeNew: () =>
      make.mutate(undefined, {
        onSuccess: () => toast.show(INVITE_NOTES.renewed),
        onError: failed,
      }),
    cancelIt: () =>
      cancel.mutate(undefined, {
        onSuccess: () => toast.show(INVITE_NOTES.cancelled),
        onError: failed,
      }),
  };
}

/** The owner's changes: make a new invite (the old code stops working), or cancel the open one. */
function OwnerActions({ open }: { readonly open: boolean }) {
  const { busy, makeNew, cancelIt } = useInviteActions();
  return (
    <>
      <Button
        label={INVITE_COPY.makeNew}
        onPress={makeNew}
        variant="outline"
        busy={busy}
        fullWidth
      />
      {open ? (
        <Button
          label={INVITE_COPY.cancel}
          onPress={cancelIt}
          variant="ghost"
          disabled={busy}
          fullWidth
        />
      ) : null}
    </>
  );
}

export function InviteCard({ group }: { readonly group: Group }) {
  const { spacing } = useTokens();
  const [now] = useState(() => Date.now());
  const invite = group.invite ?? null;
  const owner = group.role === 'owner';
  return (
    <Card header={{ label: GROUP_SETTINGS_COPY.invite }}>
      <View style={{ gap: spacing.space3 }}>
        {invite ? (
          <InviteBlock groupName={group.name} invite={invite} now={now} />
        ) : (
          <Text level={LINE_LEVEL} tone="muted">
            {owner ? INVITE_COPY.none : INVITE_COPY.noneForMember}
          </Text>
        )}
        {owner ? <OwnerActions open={invite !== null} /> : null}
      </View>
    </Card>
  );
}
