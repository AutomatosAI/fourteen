// Group settings' "For you" (C-GS; US-116, US-119, US-120): "Mute this group" (the mute of
// GET/PUT /v1/me/notifications: no pushes from the group, everything still shows here), "Leave the
// group" with the words for who is asking (src/leaving/LeaveSheet.tsx, `nextOwner` from the group),
// and for the owner "Remove a person": pick one, then confirm (src/leaving/RemoveSheet.tsx). The
// owner's member rows open the same confirm (MembersCard). After leaving, the group goes from the
// phone (the chat's newest page and posts with it; the private threads and the weight stay) and
// the gate shows start or join.

import LogOut from 'lucide-react-native/icons/log-out';
import UserMinus from 'lucide-react-native/icons/user-minus';
import { useState } from 'react';
import { View } from 'react-native';

import { useChatClearing } from '../../chat/use-chat';
import { LeaveSheet } from '../../leaving/LeaveSheet';
import { RemoveSheet } from '../../leaving/RemoveSheet';
import { LEAVING_COPY } from '../../leaving/strings';
import { useLeaveGroup, useRemoveMember } from '../../leaving/use-leaving';
import { useMuted } from '../../push/use-notifications';
import { useTokens } from '../../styles/theme';
import { Card, ListRow, Sheet, SwitchRow, Text } from '../../ui';
import type { Group } from '../schemas';
import { GROUP_SETTINGS_COPY } from '../strings';
import { leaveAskerOf, memberNamed, removableOf } from './for-you';

function MuteRow({ group }: { readonly group: Group }) {
  const { muted, setMuted, busy } = useMuted();
  if (muted === undefined) return null;
  return (
    <SwitchRow
      title={GROUP_SETTINGS_COPY.mute}
      detail={GROUP_SETTINGS_COPY.muteDetail(group.name)}
      value={muted}
      onChange={setMuted}
      disabled={busy}
    />
  );
}

function LeaveRow({ group }: { readonly group: Group }) {
  const [open, setOpen] = useState(false);
  const leave = useLeaveGroup({ groupId: group.id, alsoClear: useChatClearing() });
  const close = () => {
    setOpen(false);
    leave.reset();
  };
  return (
    <>
      <ListRow title={LEAVING_COPY.leaveRow} icon={LogOut} onPress={() => setOpen(true)} />
      <LeaveSheet
        visible={open}
        groupName={group.name}
        asker={leaveAskerOf(group)}
        onConfirm={() => leave.mutate()}
        onClose={close}
        busy={leave.isPending}
        error={leave.error ?? null}
      />
    </>
  );
}

function PickSheet(props: {
  readonly group: Group;
  readonly visible: boolean;
  readonly onPick: (memberId: string) => void;
  readonly onClose: () => void;
}) {
  const { spacing } = useTokens();
  return (
    <Sheet visible={props.visible} onClose={props.onClose}>
      <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {LEAVING_COPY.removeRow}
        </Text>
        {removableOf(props.group).map((member) => (
          <ListRow
            key={member.memberId}
            title={member.displayName}
            onPress={() => props.onPick(member.memberId)}
          />
        ))}
      </View>
    </Sheet>
  );
}

export type RemovingProps = Readonly<{
  group: Group;
  /** The member the confirm names, or null while none is picked. */
  removing: string | null;
  onRemoving: (memberId: string | null) => void;
}>;

/** The owner's confirm for removing the member picked (from the pick sheet or a member row). */
export function RemoveConfirm({ group, removing, onRemoving }: RemovingProps) {
  const remove = useRemoveMember();
  const member = memberNamed(group, removing);
  const close = () => {
    onRemoving(null);
    remove.reset();
  };
  return (
    <RemoveSheet
      visible={member !== null}
      name={member?.displayName ?? ''}
      onConfirm={() => {
        if (member !== null) remove.mutate(member.memberId, { onSuccess: close });
      }}
      onClose={close}
      busy={remove.isPending}
      error={remove.error ?? null}
    />
  );
}

function RemoveRow({ group, onRemoving }: Omit<RemovingProps, 'removing'>) {
  const [picking, setPicking] = useState(false);
  if (removableOf(group).length === 0) return null;
  return (
    <>
      <ListRow title={LEAVING_COPY.removeRow} icon={UserMinus} onPress={() => setPicking(true)} />
      <PickSheet
        group={group}
        visible={picking}
        onPick={(memberId) => {
          setPicking(false);
          onRemoving(memberId);
        }}
        onClose={() => setPicking(false)}
      />
    </>
  );
}

export function ForYouCard({ group, onRemoving }: Omit<RemovingProps, 'removing'>) {
  return (
    <Card header={{ label: GROUP_SETTINGS_COPY.forYou }} padding="space2">
      <MuteRow group={group} />
      <LeaveRow group={group} />
      <RemoveRow group={group} onRemoving={onRemoving} />
    </Card>
  );
}
