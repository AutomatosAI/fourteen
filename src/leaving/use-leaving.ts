// Leaving and removing through TanStack Query (api.ts). Leaving clears the group from the phone
// after the 204 (on-phone.ts), with any "clear this" steps the caller adds for its own stores (the
// group chat), and the gate, reading the person again, moves to start or join, saying nothing about
// the group the person chose to leave (use-no-longer-in.ts). With several groups (PRD-003 US-301)
// only that group goes: its answers, its kept mark and its chat; the next group comes on screen,
// and what is the person's for every group (the dry answers waiting, the daily question) stays.
// Removing a person reads the group, Today and the boards again, so every screen shows the group
// without them.

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { forgetGroupNights } from '../big-nights/use-nights';
import { nextAfterLeaving } from '../group/on-screen';
import {
  forgetGroupOnPhone,
  useGroupClient,
  useGroupOwner,
  useMyGroups,
  usePickGroup,
} from '../group/use-on-screen';
import { cancelAllReminders } from '../reminders/native';
import { appStorage } from '../storage/mmkv';
import { forgetGroupShare } from '../weight/use-weight';
import { clearWidgetFor } from '../widgets/use-widget-note';
import { leaveGroup, removeMember } from './api';
import { groupSteps } from './group-steps';
import { clearGroupFromPhone, type ClearStep } from './on-phone';
import { markLeftHere } from './use-no-longer-in';

export type LeaveOptions = Readonly<{
  /** The group being left: the one on screen when left out. */
  groupId?: string;
  /** The other features' stores of the group, cleared with the rest (the chat's, say). */
  alsoClear?: (groupId: string) => readonly ClearStep[];
}>;

export function useLeaveGroup(options: LeaveOptions = {}) {
  const { client, groupId: onScreen } = useGroupClient(options.groupId);
  const queryClient = useQueryClient();
  const { groups } = useMyGroups();
  const pick = usePickGroup();
  const owner = useGroupOwner();
  const groupId = options.groupId ?? onScreen;
  return useMutation({
    mutationFn: () => leaveGroup(client),
    onSuccess: () => {
      markLeftHere(groupId);
      const next = nextAfterLeaving(groups, groupId);
      forgetGroupOnPhone(owner, groupId);
      if (next !== null) pick(next.id);
      return clearGroupFromPhone({
        queryClient,
        storage: appStorage,
        cancelReminder: cancelAllReminders,
        alsoClear: [...(options.alsoClear?.(groupId) ?? []), ...groupSteps(groupId)],
        groupId,
        othersLeft: next !== null,
        forgetShare: forgetGroupShare,
        forgetNights: forgetGroupNights,
        clearWidget: () => clearWidgetFor(groupId),
      });
    },
  });
}

export function useRemoveMember() {
  const { client, groupId } = useGroupClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => removeMember(client, memberId),
    onSuccess: async () => {
      await Promise.all(
        [
          queryKeys.group(groupId),
          queryKeys.today(groupId),
          queryKeys.boards(groupId),
          queryKeys.blocks(groupId),
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}
