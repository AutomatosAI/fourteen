// Leaving and removing through TanStack Query (api.ts). Leaving clears the group from the phone
// after the 204 (on-phone.ts), with any "clear this" steps the caller adds for its own stores (the
// group chat), and the gate, reading the person again, moves to start or join, saying nothing about
// the group the person chose to leave (use-no-longer-in.ts). Removing a person
// reads the group, Today and the boards again, so every screen shows the group without them.

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { cancelReminder } from '../reminders/native';
import { appStorage } from '../storage/mmkv';
import { appWidgets } from '../widgets/shelf';
import { leaveGroup, removeMember } from './api';
import { clearGroupFromPhone, type ClearStep } from './on-phone';
import { markLeftHere } from './use-no-longer-in';

export type LeaveOptions = Readonly<{
  /** The group being left: the gate says nothing about it (use-no-longer-in.ts). */
  groupId?: string;
  /** The other features' stores of the group, cleared with the rest (the chat's, say). */
  alsoClear?: readonly ClearStep[];
}>;

export function useLeaveGroup(options: LeaveOptions = {}) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => leaveGroup(client),
    onSuccess: () => {
      if (options.groupId !== undefined) markLeftHere(options.groupId);
      return clearGroupFromPhone({
        queryClient,
        storage: appStorage,
        cancelReminder,
        alsoClear: options.alsoClear,
        clearWidget: appWidgets.clear,
      });
    },
  });
}

export function useRemoveMember() {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => removeMember(client, memberId),
    onSuccess: async () => {
      await Promise.all(
        [queryKeys.group(), queryKeys.today(), queryKeys.boards(), queryKeys.blocks()].map(
          (queryKey) => queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}
