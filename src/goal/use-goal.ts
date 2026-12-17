// The goal's changes through TanStack Query (api.ts), for the group on screen: the owner's, each
// putting what the server answered on the cached group. Another money sign takes every figure out,
// the person's own with it, so their switches are read again. Tests never import this file.

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import type { Group } from '../group/schemas';
import { useGroupClient } from '../group/use-on-screen';
import { removeGoal, saveGoal, type GoalChange } from './api';
import type { Goal } from './schemas';

function useKeepGoal(groupId: string): (goal: Goal | null) => void {
  const queryClient = useQueryClient();
  return (goal) => {
    queryClient.setQueryData<Group>(queryKeys.group(groupId), (group) =>
      group === undefined ? group : { ...group, goal },
    );
    void queryClient.invalidateQueries({ queryKey: queryKeys.sharing(groupId) });
  };
}

/** A read of the group under way would answer the goal as it was before the change. */
function useStopGroupRead(groupId: string): () => Promise<void> {
  const queryClient = useQueryClient();
  return () => queryClient.cancelQueries({ queryKey: queryKeys.group(groupId) });
}

export function useSaveGoal() {
  const { client, groupId } = useGroupClient();
  const stopRead = useStopGroupRead(groupId);
  return useMutation({
    onMutate: stopRead,
    mutationFn: (goal: GoalChange) => saveGoal(client, goal),
    onSuccess: useKeepGoal(groupId),
  });
}

export function useRemoveGoal() {
  const { client, groupId } = useGroupClient();
  const stopRead = useStopGroupRead(groupId);
  const keep = useKeepGoal(groupId);
  return useMutation({
    onMutate: stopRead,
    mutationFn: () => removeGoal(client),
    onSuccess: () => keep(null),
  });
}
