// What Auto knows wired to TanStack Query: one read (the Coaches row's count comes from it too),
// never kept on the phone (query-keys.ts: memories are not persisted), and the forgets, each read
// again after.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { forgetAllMemories, forgetMemory, readMemories } from './api';

export function useMemories() {
  const client = useApiClient();
  return useQuery({ queryKey: queryKeys.memories(), queryFn: () => readMemories(client) });
}

export function useForgetMemory() {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => forgetMemory(client, id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.memories() }),
  });
}

export function useForgetAll() {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => forgetAllMemories(client),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.memories() }),
  });
}
