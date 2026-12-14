// Leaving and removing through TanStack Query (api.ts). Leaving clears the group from the phone
// after the 204 (on-phone.ts), with any "clear this" steps the caller adds for its own stores (the
// group chat), and the gate, reading the person again, moves to start or join. Removing a person
// reads the group, Today and the boards again, so every screen shows the group without them.

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { cancelReminder } from '../reminders/native';
import { appStorage } from '../storage/mmkv';
import { leaveGroup, removeMember } from './api';
import { clearGroupFromPhone, type ClearStep } from './on-phone';

export type LeaveOptions = Readonly<{
  /** The other features' stores of the group, cleared with the rest (the chat's, say). */
  alsoClear?: readonly ClearStep[];
}>;

export function useLeaveGroup(options: LeaveOptions = {}) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => leaveGroup(client),
    onSuccess: () =>
      clearGroupFromPhone({
        queryClient,
        storage: appStorage,
        cancelReminder,
        alsoClear: options.alsoClear,
      }),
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
