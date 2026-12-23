// Group settings' "For you" (C-GS; US-116, US-119, US-120): "Mute this group" (the mute of
// GET/PUT /v1/me/notifications: no pushes from the group, everything still shows here), "Leave the
// group" with the words for who is asking (src/leaving/LeaveSheet.tsx, `nextOwner` from the group),
// and for the owner "Remove a person": pick one, then confirm (src/leaving/RemoveSheet.tsx). The
// owner's member rows open the same confirm (MembersCard). After leaving, the group goes from the
// phone (the chat's newest page and posts with it; the private threads and the weight stay) and
// the gate shows start or join; with several groups (PRD-003 US-301) only that group goes, the next
// comes on screen and the Group place opens. "Start or join another group" is here for everyone
// (the groups sheet's start and join), and at five groups one plain line says why it is not.

import { useRouter } from 'expo-router';
import LogOut from 'lucide-react-native/icons/log-out';
import Plus from 'lucide-react-native/icons/plus';
import UserMinus from 'lucide-react-native/icons/user-minus';
import { useState } from 'react';
import { View } from 'react-native';

import { useChatClearing } from '../../chat/use-chat';
import { LeaveSheet } from '../../leaving/LeaveSheet';
import { RemoveSheet } from '../../leaving/RemoveSheet';
import { LEAVING_COPY } from '../../leaving/strings';
import { useLeaveGroup, useRemoveMember } from '../../leaving/use-leaving';
import { useMuted } from '../../push/use-notifications';
import { routes } from '../../navigation/routes';
import { useTokens } from '../../styles/theme';
import { GroupsSheet } from '../GroupsSheet';
import { canAddGroup } from '../on-screen';
import { useMyGroups } from '../use-on-screen';
import { Card, ListRow, Sheet, SwitchRow, Text } from '../../ui';
import type { Group } from '../schemas';
import { GROUP_SETTINGS_COPY, GROUPS_COPY } from '../strings';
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
  const router = useRouter();
  const leave = useLeaveGroup({ groupId: group.id, alsoClear: useChatClearing() });
  const { several } = useMyGroups();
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
        only={!several}
        onConfirm={() =>
          leave.mutate(undefined, {
            // one of several: the next group is on screen, its chat opens
            onSuccess: () => (several ? router.navigate(routes.group) : undefined),
          })
        }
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

/** Start or join another group, for everyone; at five groups, the line that says why not. */
function AnotherRow() {
  const { groups } = useMyGroups();
  const [open, setOpen] = useState(false);
  if (!canAddGroup(groups)) {
    return (
      <Text level={5} tone="muted">
        {GROUPS_COPY.atMost}
      </Text>
    );
  }
  return (
    <>
      <ListRow title={GROUPS_COPY.startOrJoin} icon={Plus} onPress={() => setOpen(true)} />
      <GroupsSheet visible={open} onClose={() => setOpen(false)} addOnly />
    </>
  );
}

export function ForYouCard({ group, onRemoving }: Omit<RemovingProps, 'removing'>) {
  return (
    <Card header={{ label: GROUP_SETTINGS_COPY.forYou }} padding="space2">
      <MuteRow group={group} />
      <LeaveRow group={group} />
      <RemoveRow group={group} onRemoving={onRemoving} />
      <AnotherRow />
    </Card>
  );
}
